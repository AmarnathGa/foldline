"use client";
import { useState } from "react";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import { Action, ErrorText } from "@/components/ui";
import { download } from "@/lib/pdf";

export default function WatermarkPage() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("CONFIDENTIAL");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const doc = await PDFDocument.load(await file.arrayBuffer());
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const size = 60;
      const w = font.widthOfTextAtSize(text, size);
      const c = Math.SQRT1_2;
      for (const page of doc.getPages()) {
        const { width, height } = page.getSize();
        page.drawText(text, {
          x: width / 2 - (w / 2) * c + (size / 3) * c,
          y: height / 2 - (w / 2) * c - (size / 3) * c,
          size, font, rotate: degrees(45), color: rgb(0.5, 0.5, 0.5), opacity: 0.3,
        });
      }
      download(await doc.save(), "watermarked.pdf");
    } catch {
      setError("The file could not be read, or the text has characters this font cannot draw. Use plain letters and numbers.");
    }
    setBusy(false);
  }

  return (
    <ToolShell slug="watermark-pdf">
      <Dropzone accept=".pdf" label={file ? `Selected: ${file.name}. Choose another file to replace it.` : "Choose a PDF file or drop it here"} onFiles={(f) => setFile(f[0])} />
      <label className="mt-6 block">
        <span className="font-semibold">Watermark text</span>
        <input value={text} onChange={(e) => setText(e.target.value)} className="mt-2 block w-full rounded-sm border border-line bg-white px-3 py-2" />
      </label>
      <ErrorText>{error}</ErrorText>
      <Action disabled={!file || !text.trim() || busy} onClick={run}>{busy ? "Working…" : "Add watermark"}</Action>
    </ToolShell>
  );
}
