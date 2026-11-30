"use client";
import { useState } from "react";
import { PDFDocument } from "pdf-lib";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import FileList from "@/components/FileList";
import { Action, ErrorText } from "@/components/ui";
import { download } from "@/lib/pdf";

export default function MergePage() {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    try {
      const out = await PDFDocument.create();
      for (const f of files) {
        const src = await PDFDocument.load(await f.arrayBuffer());
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((p) => out.addPage(p));
      }
      download(await out.save(), "merged.pdf");
    } catch {
      setError("A file could not be read. It may be damaged or password-protected.");
    }
    setBusy(false);
  }

  return (
    <ToolShell slug="merge-pdf">
      <Dropzone accept=".pdf" multiple label="Choose PDF files or drop them here" onFiles={(f) => setFiles((p) => [...p, ...f])} />
      <FileList files={files} onChange={setFiles} />
      <ErrorText>{error}</ErrorText>
      <Action disabled={files.length < 2 || busy} onClick={run}>{busy ? "Merging…" : "Merge PDFs"}</Action>
    </ToolShell>
  );
}
