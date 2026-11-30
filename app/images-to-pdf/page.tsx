"use client";
import { useState } from "react";
import { PDFDocument } from "pdf-lib";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import FileList from "@/components/FileList";
import { Action, ErrorText } from "@/components/ui";
import { download } from "@/lib/pdf";

export default function ImagesPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    try {
      const out = await PDFDocument.create();
      for (const f of files) {
        const bytes = await f.arrayBuffer();
        const img = f.name.toLowerCase().endsWith(".png") ? await out.embedPng(bytes) : await out.embedJpg(bytes);
        const page = out.addPage([img.width, img.height]);
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      }
      download(await out.save(), "images.pdf");
    } catch {
      setError("An image could not be read. Use valid JPG or PNG files.");
    }
    setBusy(false);
  }

  return (
    <ToolShell slug="images-to-pdf">
      <Dropzone accept=".jpg,.jpeg,.png" multiple label="Choose JPG or PNG images or drop them here" onFiles={(f) => setFiles((p) => [...p, ...f])} />
      <FileList files={files} onChange={setFiles} />
      <ErrorText>{error}</ErrorText>
      <Action disabled={!files.length || busy} onClick={run}>{busy ? "Creating…" : "Create PDF"}</Action>
    </ToolShell>
  );
}
