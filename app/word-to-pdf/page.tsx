"use client";
import { useState } from "react";
import { PDFDocument, StandardFonts } from "pdf-lib";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import { Action, ErrorText } from "@/components/ui";
import { download } from "@/lib/pdf";

// Word fonts that are often missing on other devices, with look-alike fallbacks (open-licensed, loaded only if needed)
const CDN = "https://cdn.jsdelivr.net/fontsource/fonts";
const FACES: [string, string[], string[]][] = [
  ["Calibri", ["Calibri", "Carlito"], ["carlito", "lato"]],
  ["Cambria", ["Cambria", "Caladea"], ["caladea", "tinos"]],
  ["Arial", ["Arial", "Liberation Sans", "Arimo"], ["arimo"]],
  ["Times New Roman", ["Times New Roman", "Liberation Serif", "Tinos"], ["tinos"]],
  ["Courier New", ["Courier New", "Liberation Mono", "Cousine"], ["cousine"]],
  ["Georgia", ["Georgia"], ["tinos"]],
  ["Verdana", ["Verdana"], ["open-sans"]],
  ["Segoe UI", ["Segoe UI"], ["open-sans"]],
  ["Aptos", ["Aptos"], ["lato"]],
];
const STYLES: [number, "normal" | "italic", string][] = [[400, "normal", ""], [700, "normal", " Bold"], [400, "italic", " Italic"], [700, "italic", " Bold Italic"]];
const fontCss = () =>
  FACES.flatMap(([name, locals, ids]) =>
    STYLES.map(([w, s, suffix]) => {
      const src = [...locals.map((l) => `local("${l}${suffix}")`), ...ids.map((id) => `url(${CDN}/${id}@latest/latin-${w}-${s}.woff)`)].join(",");
      return `@font-face{font-family:"${name}";font-weight:${w};font-style:${s};src:${src};}`;
    })
  ).join("\n");

async function convert(file: File, onProgress: (s: string) => void) {
  const { renderAsync } = await import("docx-preview");
  const { toCanvas, getFontEmbedCSS } = await import("html-to-image");
  const html2canvas = (await import("html2canvas")).default;

  // Draw the document off-screen exactly as Word lays it out (fonts, colors, tables, images, headers, footers)
  const root = document.createElement("div");
  root.style.cssText = "position:absolute;left:-100000px;top:0;";
  const fonts = document.createElement("style");
  fonts.textContent = fontCss();
  const styleHost = document.createElement("div");
  const host = document.createElement("div");
  root.append(fonts, styleHost, host);
  document.body.appendChild(root);

  try {
    onProgress("Reading the document…");
    await renderAsync(await file.arrayBuffer(), host, styleHost, {
      className: "docx", inWrapper: false, breakPages: true, ignoreLastRenderedPageBreak: true,
      renderHeaders: true, renderFooters: true, renderFootnotes: true, renderEndnotes: true,
      experimental: true, useBase64URL: true,
    });
    host.getBoundingClientRect(); // make the browser lay everything out so the fonts start loading
    await document.fonts.ready;
    const pages = Array.from(host.querySelectorAll<HTMLElement>("section.docx"));
    if (!pages.length) throw new Error("empty");

    // The browser draws each page itself, so text, borders and line breaks match Word's layout.
    // html2canvas is kept only as a backup for browsers where that fails.
    const safari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
    const fontEmbedCSS = await getFontEmbedCSS(pages[0]).catch(() => undefined);
    const snap = async (el: HTMLElement) => {
      try {
        const opts = { pixelRatio: 2, backgroundColor: "#ffffff", fontEmbedCSS };
        if (safari) await toCanvas(el, opts).catch(() => null); // Safari needs a warm-up render
        return await toCanvas(el, opts);
      } catch {
        return await html2canvas(el, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
      }
    };

    const pdf = await PDFDocument.create();
    pdf.setTitle(file.name.replace(/\.docx$/i, ""));
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const known = new Set(font.getCharacterSet());

    for (let i = 0; i < pages.length; i++) {
      onProgress(`Converting page ${i + 1} of ${pages.length}…`);
      const el = pages[i];
      const canvas = await snap(el);
      const b64 = canvas.toDataURL("image/jpeg", 0.95).split(",")[1];
      const img = await pdf.embedJpg(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
      const w = el.offsetWidth * 0.75, h = el.offsetHeight * 0.75; // CSS pixels to PDF points: the page keeps the size set in Word
      const page = pdf.addPage([w, h]);
      page.drawImage(img, { x: 0, y: 0, width: w, height: h });
      canvas.width = 0;

      try { // hidden text layer so viewers can search and select the text
        const pr = el.getBoundingClientRect();
        const range = document.createRange();
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.textContent ?? "";
          for (const m of text.matchAll(/\S+/g)) {
            const word = Array.from(m[0]).filter((c) => known.has(c.codePointAt(0)!)).join("");
            if (!word) continue;
            range.setStart(node, m.index!);
            range.setEnd(node, m.index! + m[0].length);
            const r = range.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            const size = Math.min(Math.max(r.width / font.widthOfTextAtSize(word, 1), 3), r.height * 1.2);
            page.drawText(word, { x: (r.left - pr.left) * 0.75, y: h - (r.bottom - pr.top) * 0.75 + r.height * 0.15, size, font, opacity: 0 });
          }
        }
      } catch { /* the page picture is already saved, so the text layer is optional */ }
    }
    return await pdf.save();
  } finally {
    root.remove();
  }
}

export default function WordToPdfPage() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function run() {
    if (!file) return;
    setBusy(true); setError("");
    try {
      download(await convert(file, setStatus), file.name.replace(/\.docx$/i, "") + ".pdf");
    } catch {
      setError("This file could not be converted. Use a .docx file (Word 2007 or newer) that is not password-protected. Older .doc files must be saved as .docx first.");
    }
    setStatus("");
    setBusy(false);
  }

  return (
    <ToolShell slug="word-to-pdf">
      <Dropzone accept=".docx" label={file ? `Selected: ${file.name}. Choose another file to replace it.` : "Choose a Word file (.docx) or drop it here"} onFiles={(f) => setFile(f[0])} />
      <ErrorText>{error}</ErrorText>
      <Action disabled={!file || busy} onClick={run}>{busy ? "Converting…" : "Convert to PDF"}</Action>
      {busy && <p className="mt-3 text-ink/70" aria-live="polite">{status} Please keep this tab open.</p>}
      <p className="mt-6 text-sm text-ink/70">
        The PDF keeps your document&apos;s fonts, colors, alignment, tables, pictures, headers, footers and page size. Fonts that are not installed on your device are swapped for the closest match. Each page is saved as a picture with a hidden text layer, so most PDF viewers can still search and select the text. Very complex Word features, such as SmartArt, charts and special text-box effects, may not look exactly the same.
      </p>
    </ToolShell>
  );
}
