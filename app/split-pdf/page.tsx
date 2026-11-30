"use client";
import { useState } from "react";
import { PDFDocument } from "pdf-lib";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import { Action, ErrorText } from "@/components/ui";
import { download, parseRanges } from "@/lib/pdf";

export default function SplitPage() {
  const [file, setFile] = useState<File | null>(null);
  const [ranges, setRanges] = useState("1");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const src = await PDFDocument.load(await file.arrayBuffer());
      const idx = parseRanges(ranges, src.getPageCount());
      const out = await PDFDocument.create();
      (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
      download(await out.save(), "extracted.pdf");
    } catch (e) {
      setError(e instanceof Error && e.message.includes("page") ? e.message : e instanceof Error && e.message.startsWith('"') ? e.message : "The file could not be read, or the pages are invalid.");
    }
    setBusy(false);
  }

  return (
    <ToolShell slug="split-pdf">
      <Dropzone accept=".pdf" label={file ? `Selected: ${file.name}. Choose another file to replace it.` : "Choose a PDF file or drop it here"} onFiles={(f) => setFile(f[0])} />
      {file && (
        <label className="mt-6 block">
          <span className="font-semibold">Pages to extract</span>
          <input
            value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="1-3, 5, 8-10"
            className="mt-2 block w-full rounded-sm border border-line bg-white px-3 py-2"
          />
        </label>
      )}
      <ErrorText>{error}</ErrorText>
      <Action disabled={!file || busy} onClick={run}>{busy ? "Working…" : "Extract pages"}</Action>
    </ToolShell>
  );
}
