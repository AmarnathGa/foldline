"use client";
import { useState } from "react";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import { Action, ErrorText } from "@/components/ui";

const LANGS: [string, string][] = [
  ["eng", "English"], ["hin", "Hindi"], ["tel", "Telugu"],
  ["spa", "Spanish"], ["fra", "French"], ["deu", "German"],
];
const MAX_PAGES = 20;

export default function OcrPage() {
  const [file, setFile] = useState<File | null>(null);
  const [lang, setLang] = useState("eng");
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function run() {
    if (!file) return;
    setBusy(true);
    setError("");
    setText("");
    setCopied(false);
    let stop: (() => Promise<unknown>) | null = null;
    try {
      const { createWorker } = await import("tesseract.js");
      let label = "Reading";
      setStatus("Loading language data…");
      const worker = await createWorker(lang, 1, {
        logger: (m) => {
          if (m.status === "recognizing text") setStatus(`${label}: ${Math.round(m.progress * 100)}%`);
        },
      });
      stop = () => worker.terminate();

      const parts: string[] = [];
      if (file.name.toLowerCase().endsWith(".pdf")) {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url
        ).toString();
        const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
        const total = Math.min(pdf.numPages, MAX_PAGES);
        for (let n = 1; n <= total; n++) {
          label = `Page ${n} of ${total}`;
          setStatus(`${label}: preparing…`);
          const page = await pdf.getPage(n);
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
          const { data } = await worker.recognize(canvas);
          parts.push(total > 1 ? `--- Page ${n} ---\n${data.text}` : data.text);
        }
        if (pdf.numPages > MAX_PAGES) parts.push(`(Only the first ${MAX_PAGES} pages were read.)`);
      } else {
        const { data } = await worker.recognize(file);
        parts.push(data.text);
      }

      const result = parts.join("\n\n").trim();
      if (!result) setError("No text was found. Try a sharper, higher-resolution scan, or pick the correct language.");
      setText(result);
    } catch {
      setError("This file could not be read. Check that it is a valid image or PDF and that you are online (language data is downloaded once).");
    } finally {
      if (stop) await stop();
      setStatus("");
      setBusy(false);
    }
  }

  function saveTxt() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "ocr-text.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const small = "rounded-sm border border-line px-3 py-1 text-sm hover:border-accent";

  return (
    <ToolShell slug="ocr">
      <Dropzone
        accept=".pdf,.jpg,.jpeg,.png"
        label={file ? `Selected: ${file.name}. Choose another file to replace it.` : "Choose a scanned PDF or image, or drop it here"}
        onFiles={(f) => setFile(f[0])}
      />
      <label className="mt-6 block">
        <span className="font-semibold">Language in the document</span>
        <select
          value={lang} onChange={(e) => setLang(e.target.value)}
          className="mt-2 block w-full rounded-sm border border-line bg-white px-3 py-2"
        >
          {LANGS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
      <ErrorText>{error}</ErrorText>
      <Action disabled={!file || busy} onClick={run}>{busy ? "Reading…" : "Extract text"}</Action>
      {status && <p className="mt-3 text-ink/70" aria-live="polite">{status}</p>}
      {text && (
        <div className="mt-8">
          <div className="mb-2 flex items-center gap-2">
            <h2 className="mr-auto text-xl font-semibold">Extracted text</h2>
            <button className={small} onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); }}>
              {copied ? "Copied" : "Copy text"}
            </button>
            <button className={small} onClick={saveTxt}>Download .txt</button>
          </div>
          <textarea
            value={text} onChange={(e) => setText(e.target.value)} rows={14}
            className="w-full rounded-sm border border-line bg-white p-3 font-mono text-sm"
          />
        </div>
      )}
    </ToolShell>
  );
}
