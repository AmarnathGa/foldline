"use client";
import { useRef, useState } from "react";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import { Action, ErrorText } from "@/components/ui";
import { download } from "@/lib/pdf";

type Fam = "sans" | "serif" | "mono";
type Box = {
  id: string; left: number; top: number; base: number; w: number; h: number; fs: number;
  text: string; orig: string; bg: [number, number, number]; fam: Fam; isNew?: boolean;
};
type PageData = { w: number; h: number; scale: number; img: string; boxes: Box[] };
type TI = { str: string; transform: number[]; width: number; fontName: string };

const MAX_PAGES = 30;
const FONT_CSS: Record<Fam, string> = {
  sans: "Helvetica, Arial, sans-serif",
  serif: "'Times New Roman', Times, serif",
  mono: "'Courier New', monospace",
};

// 2D matrix multiply, same maths as pdf.js Util.transform
const mul = (m: number[], n: number[]) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

function buildBoxes(
  tc: { items: unknown[]; styles: Record<string, { fontFamily: string }> },
  vp: { transform: number[]; scale: number },
  ctx: CanvasRenderingContext2D,
  pageNo: number
): Box[] {
  type Line = { left: number; right: number; base: number; fs: number; text: string; fam: Fam };
  const lines: Line[] = [];
  for (const it of tc.items as TI[]) {
    if (typeof it.str !== "string" || !it.str.trim()) continue;
    const t = mul(vp.transform, it.transform);
    const fs = Math.hypot(t[2], t[3]);
    const left = t[4], base = t[5], right = left + it.width * vp.scale;
    const ff = tc.styles[it.fontName]?.fontFamily ?? "";
    const fam: Fam = /mono|courier/i.test(ff) ? "mono" : /serif/i.test(ff) && !/sans/i.test(ff) ? "serif" : "sans";
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.base - base) < fs * 0.3 && left - last.right < fs && left >= last.left - 1) {
      const gap = left - last.right;
      last.text += (gap > fs * 0.15 && !last.text.endsWith(" ") ? " " : "") + it.str;
      last.right = Math.max(last.right, right);
    } else {
      lines.push({ left, right, base, fs, text: it.str, fam });
    }
  }
  return lines.map((l, i) => {
    const top = l.base - l.fs * 0.85;
    const sx = Math.max(0, Math.floor(l.left) - 3);
    const sy = Math.min(ctx.canvas.height - 1, Math.max(0, Math.floor(l.base - l.fs * 0.3)));
    const d = ctx.getImageData(sx, sy, 1, 1).data;
    const text = l.text.trim();
    return {
      id: `${pageNo}-${i}`, left: l.left, top, base: l.base, w: l.right - l.left, h: l.fs * 1.15,
      fs: l.fs, text, orig: text, bg: [d[0], d[1], d[2]] as [number, number, number], fam: l.fam,
    };
  });
}

export default function EditPdfPage() {
  const wrap = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageData[]>([]);
  const [mode, setMode] = useState<"edit" | "add">("edit");
  const [focus, setFocus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function load(f: File) {
    setFile(f); setPages([]); setError(""); setNote(""); setBusy(true);
    try {
      const buf = await f.arrayBuffer();
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const pdf = await pdfjs.getDocument({ data: buf.slice(0) }).promise;
      const avail = Math.min(wrap.current?.clientWidth ?? 800, 900);
      const total = Math.min(pdf.numPages, MAX_PAGES);
      const out: PageData[] = [];
      for (let n = 1; n <= total; n++) {
        const page = await pdf.getPage(n);
        const scale = avail / page.getViewport({ scale: 1 }).width;
        const vp = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const tc = await page.getTextContent();
        out.push({ w: canvas.width, h: canvas.height, scale, img: canvas.toDataURL("image/jpeg", 0.92), boxes: buildBoxes(tc, vp, ctx, n) });
      }
      setPages(out);
      const chars = out.reduce((s, p) => s + p.boxes.length, 0);
      if (!chars) setNote("No editable text was found. This looks like a scanned PDF. Run it through the OCR tool first, or use Add text.");
      else if (pdf.numPages > MAX_PAGES) setNote(`Only the first ${MAX_PAGES} pages are shown and will be saved in the editor view.`);
    } catch {
      setError("This PDF could not be opened. It may be damaged or password-protected.");
    }
    setBusy(false);
  }

  const patch = (pi: number, id: string, p: Partial<Box>) =>
    setPages((all) => all.map((pg, i) => (i !== pi ? pg : { ...pg, boxes: pg.boxes.map((b) => (b.id === id ? { ...b, ...p } : b)) })));
  const remove = (pi: number, id: string) =>
    setPages((all) => all.map((pg, i) => (i !== pi ? pg : { ...pg, boxes: pg.boxes.filter((b) => b.id !== id) })));

  function addBox(pi: number, e: React.MouseEvent<HTMLDivElement>) {
    if (mode !== "add" || e.target !== e.currentTarget) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const fs = 12 * pages[pi].scale;
    const box: Box = {
      id: `n-${Date.now()}`, left: x, top: y, base: y + fs * 0.85, w: 140, h: fs * 1.3, fs,
      text: "", orig: "", bg: [255, 255, 255], fam: "sans", isNew: true,
    };
    setPages((all) => all.map((pg, i) => (i !== pi ? pg : { ...pg, boxes: [...pg.boxes, box] })));
  }

  async function save() {
    if (!file) return;
    setBusy(true); setError("");
    try {
      const doc = await PDFDocument.load(await file.arrayBuffer());
      const fonts = {
        sans: await doc.embedFont(StandardFonts.Helvetica),
        serif: await doc.embedFont(StandardFonts.TimesRoman),
        mono: await doc.embedFont(StandardFonts.Courier),
      };
      const docPages = doc.getPages();
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        const page = docPages[i];
        const { width: pw, height: ph } = page.getSize();
        const sx = pw / p.w, sy = ph / p.h;
        for (const b of p.boxes) {
          if (b.text === b.orig) continue;
          const size = b.fs / p.scale;
          const x = b.left * sx;
          const y = ph - b.base * sy;
          if (!b.isNew) {
            page.drawRectangle({
              x: x - 1, y: y - size * 0.25, width: b.w * sx + 2, height: size * 1.2,
              color: rgb(b.bg[0] / 255, b.bg[1] / 255, b.bg[2] / 255),
            });
          }
          if (b.text.trim()) page.drawText(b.text, { x, y, size, font: fonts[b.fam], color: rgb(0, 0, 0) });
        }
      }
      download(await doc.save(), "edited.pdf");
    } catch {
      setError("The PDF could not be saved. Your text may contain characters that the standard fonts cannot draw. Use plain Latin letters, numbers and common symbols.");
    }
    setBusy(false);
  }

  const modeBtn = (m: "edit" | "add", label: string) => (
    <button
      onClick={() => setMode(m)} aria-pressed={mode === m}
      className={`rounded-sm border px-4 py-2 text-sm font-semibold ${mode === m ? "border-navy bg-navy text-white" : "border-line bg-white hover:border-accent"}`}
    >
      {label}
    </button>
  );

  return (
    <ToolShell slug="edit-pdf" wide>
      <div ref={wrap}>
        {!pages.length && (
          <Dropzone accept=".pdf" label={busy ? "Opening your PDF…" : "Choose a PDF file or drop it here"} onFiles={(f) => load(f[0])} />
        )}
        <ErrorText>{error}</ErrorText>
        {note && <p className="mt-4 border-l-4 border-gold bg-white px-4 py-3">{note}</p>}

        {pages.length > 0 && (
          <>
            <div className="sticky top-20 z-10 -mx-1 mb-6 flex flex-wrap items-center gap-2 border border-line bg-white px-3 py-2">
              {modeBtn("edit", "Edit text")}
              {modeBtn("add", "Add text")}
              <span className="mr-auto text-sm text-ink/70">
                {mode === "edit" ? "Click any text on the page to change it." : "Click an empty spot on the page to type new text."}
              </span>
              <Action className="!mt-0 px-5 py-2" disabled={busy} onClick={save}>{busy ? "Saving…" : "Download PDF"}</Action>
            </div>
            <p className="mb-6 text-sm text-ink/70">
              Edited text uses standard fonts (Helvetica, Times or Courier), so it can look slightly different from the original.
            </p>
            {pages.map((p, pi) => (
              <div
                key={pi} onClick={(e) => addBox(pi, e)}
                className={`relative mx-auto mb-8 border border-line shadow-md ${mode === "add" ? "cursor-text" : ""}`}
                style={{ width: p.w, height: p.h, backgroundImage: `url(${p.img})`, backgroundSize: "100% 100%" }}
              >
                {p.boxes.map((b) => {
                  const changed = b.text !== b.orig;
                  const visible = b.isNew || changed || focus === b.id;
                  return (
                    <input
                      key={b.id} value={b.text} autoFocus={b.isNew && !b.text} aria-label="Page text"
                      onChange={(e) => patch(pi, b.id, { text: e.target.value })}
                      onFocus={() => setFocus(b.id)}
                      onBlur={() => { setFocus(null); if (b.isNew && !b.text.trim()) remove(pi, b.id); }}
                      className="absolute m-0 border-0 p-0 outline-offset-0 hover:outline hover:outline-1 hover:outline-gold focus:outline focus:outline-2 focus:outline-gold"
                      style={{
                        left: b.left, top: b.top, height: b.h, lineHeight: `${b.h}px`, fontSize: b.fs,
                        width: Math.min(p.w - b.left, Math.max(b.w + 6, b.text.length * b.fs * 0.5)),
                        fontFamily: FONT_CSS[b.fam],
                        color: visible ? "#000" : "transparent", caretColor: "#000",
                        background: visible && !b.isNew ? `rgb(${b.bg.join(",")})` : "transparent",
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </>
        )}
      </div>
    </ToolShell>
  );
}
