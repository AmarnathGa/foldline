"use client";
import { useRef, useState } from "react";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import { ErrorText } from "@/components/ui";
import { download } from "@/lib/pdf";

type Fam = string; // a key from FONT_LIST below
type Box = {
  id: string; left: number; top: number; base: number; w: number; h: number; fs: number;
  text: string; orig: string; bg: [number, number, number]; fam: Fam; isNew?: boolean;
  bold: boolean; italic: boolean; underline: boolean; color: string; ofs: number; ofam: Fam; dirty?: boolean;
};
type Erase = { id: number; x: number; y: number; w: number; h: number; bg: [number, number, number] };
type PageData = { w: number; h: number; scale: number; img: string; view: number[]; boxes: Box[]; erases: Erase[] };
type TI = { str: string; transform: number[]; width: number; fontName: string };

const MAX_PAGES = 30;
type FontDef = { key: string; label: string; css: string; group: string; id?: string; weights: number[]; italic: boolean };
const std = (key: string, label: string, css: string): FontDef => ({ key, label, css, group: "Standard", weights: [400, 700], italic: true });
const web = (id: string, label: string, group: string, generic: string, weights: number[], italic: boolean): FontDef => ({
  key: id, id, label, group, weights, italic, css: `"fl-${id}", ${generic}`,
});
const FONT_LIST: FontDef[] = [
  std("sans", "Helvetica", "Helvetica, Arial, sans-serif"),
  std("serif", "Times", "'Times New Roman', Times, serif"),
  std("mono", "Courier", "'Courier New', monospace"),
  web("roboto", "Roboto", "Sans-serif", "sans-serif", [400, 700], true),
  web("open-sans", "Open Sans", "Sans-serif", "sans-serif", [400, 700], true),
  web("lato", "Lato", "Sans-serif", "sans-serif", [400, 700], true),
  web("montserrat", "Montserrat", "Sans-serif", "sans-serif", [400, 700], true),
  web("poppins", "Poppins", "Sans-serif", "sans-serif", [400, 700], true),
  web("inter", "Inter", "Sans-serif", "sans-serif", [400, 700], false),
  web("source-sans-3", "Source Sans", "Sans-serif", "sans-serif", [400, 700], true),
  web("merriweather", "Merriweather", "Serif", "serif", [400, 700], true),
  web("playfair-display", "Playfair Display", "Serif", "serif", [400, 700], true),
  web("lora", "Lora", "Serif", "serif", [400, 700], true),
  web("libre-baskerville", "Libre Baskerville", "Serif", "serif", [400, 700], true),
  web("eb-garamond", "EB Garamond", "Serif", "serif", [400, 700], true),
  web("roboto-mono", "Roboto Mono", "Monospace", "monospace", [400, 700], true),
  web("source-code-pro", "Source Code Pro", "Monospace", "monospace", [400, 700], true),
  web("dancing-script", "Dancing Script", "Handwriting and display", "cursive", [400, 700], false),
  web("caveat", "Caveat", "Handwriting and display", "cursive", [400, 700], false),
  web("pacifico", "Pacifico", "Handwriting and display", "cursive", [400], false),
  web("lobster", "Lobster", "Handwriting and display", "cursive", [400], false),
  web("oswald", "Oswald", "Handwriting and display", "sans-serif", [400, 700], false),
  web("bebas-neue", "Bebas Neue", "Handwriting and display", "sans-serif", [400], false),
];
const FONTS: Record<string, FontDef> = Object.fromEntries(FONT_LIST.map((f) => [f.key, f]));
const FONT_GROUPS = ["Standard", "Sans-serif", "Serif", "Monospace", "Handwriting and display"];

// Extra fonts come from the Fontsource CDN (open-licensed Google Fonts) and are only downloaded when used.
const fontUrl = (d: FontDef, w: number, italic: boolean) =>
  `https://cdn.jsdelivr.net/fontsource/fonts/${d.id}@latest/latin-${w}-${italic ? "italic" : "normal"}.woff`;
const webLoaded = new Set<string>();
function ensureWebFont(d: FontDef) {
  if (!d.id || webLoaded.has(d.id) || typeof document === "undefined") return;
  webLoaded.add(d.id);
  const v: [number, boolean][] = [[400, false]];
  if (d.weights.includes(700)) v.push([700, false]);
  if (d.italic) { v.push([400, true]); if (d.weights.includes(700)) v.push([700, true]); }
  for (const [w, i] of v) {
    new FontFace(`fl-${d.id}`, `url(${fontUrl(d, w, i)})`, { weight: String(w), style: i ? "italic" : "normal" })
      .load().then((f) => document.fonts.add(f)).catch(() => {});
  }
}

const FONT_NAMES: Record<Fam, StandardFonts[]> = {
  sans: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  serif: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  mono: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};
const isChanged = (b: Box) => (b.isNew ? b.text !== "" : b.text !== b.orig || !!b.dirty);
const hexToRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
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
      id: `${pageNo}-${i}`, left: l.left, top, base: l.base, w: Math.max(l.right - l.left, text.length * l.fs * 0.3), h: l.fs * 1.15,
      fs: l.fs, text, orig: text, bg: [d[0], d[1], d[2]] as [number, number, number], fam: l.fam,
      bold: false, italic: false, underline: false, color: "#000000", ofs: l.fs, ofam: l.fam,
    };
  });
}

export default function EditPdfPage() {
  const wrap = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageData[]>([]);
  const [mode, setMode] = useState<"edit" | "add" | "erase">("edit");
  const ctxs = useRef<CanvasRenderingContext2D[]>([]);
  const [drag, setDrag] = useState<{ pi: number; x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [sel, setSel] = useState<{ pi: number; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function load(f: File) {
    setFile(f); setPages([]); setError(""); setNote(""); setBusy(true); ctxs.current = [];
    try {
      const buf = await f.arrayBuffer();
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const pdf = await pdfjs.getDocument({ data: buf.slice(0) }).promise;
      const avail = Math.min(wrap.current?.clientWidth ?? 800, 900);
      const total = Math.min(pdf.numPages, MAX_PAGES);
      const out: PageData[] = [];
      let rotated = false;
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
        ctxs.current.push(ctx);
        if (page.rotate) rotated = true;
        out.push({ w: canvas.width, h: canvas.height, scale, img: canvas.toDataURL("image/jpeg", 0.92), view: page.view, boxes: buildBoxes(tc, vp, ctx, n), erases: [] });
      }
      setPages(out);
      const chars = out.reduce((s, p) => s + p.boxes.length, 0);
      if (!chars) setNote("No editable text was found. This looks like a scanned PDF. Run it through the OCR tool first, or use Add text.");
      else if (rotated) setNote("This PDF has rotated pages, so edits on those pages may land in the wrong place. Check the downloaded file.");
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
      bold: false, italic: false, underline: false, color: "#000000", ofs: fs, ofam: "sans",
    };
    setPages((all) => all.map((pg, i) => (i !== pi ? pg : { ...pg, boxes: [...pg.boxes, box] })));
  }

  const selBox = sel ? pages[sel.pi]?.boxes.find((b) => b.id === sel.id) : undefined;
  const selDef = (selBox && FONTS[selBox.fam]) || FONTS.sans;
  const canBold = selDef.id ? selDef.weights.includes(700) : true;
  const canItalic = selDef.id ? selDef.italic : true;
  const pickFont = (key: string) => {
    const d = FONTS[key] ?? FONTS.sans;
    ensureWebFont(d);
    const cb = d.id ? d.weights.includes(700) : true, ci = d.id ? d.italic : true;
    fmt({ fam: key, bold: !!selBox?.bold && cb, italic: !!selBox?.italic && ci });
  };
  const fmt = (p: Partial<Box>) => sel && patch(sel.pi, sel.id, { ...p, dirty: true });
  const setSize = (pt: number) => {
    if (!sel || !selBox || !(pt >= 4 && pt <= 200)) return;
    const fs = pt * pages[sel.pi].scale;
    fmt(selBox.isNew ? { fs, top: selBox.base - fs * 0.85, h: fs * 1.3 } : { fs });
  };
  const del = () => {
    if (!sel || !selBox) return;
    if (selBox.isNew) { remove(sel.pi, sel.id); setSel(null); } else patch(sel.pi, sel.id, { text: "" });
  };
  const reset = () => {
    if (!sel || !selBox || selBox.isNew) return;
    patch(sel.pi, sel.id, { text: selBox.orig, fs: selBox.ofs, fam: selBox.ofam, bold: false, italic: false, underline: false, color: "#000000", dirty: false });
  };

  function pdown(pi: number, e: React.PointerEvent<HTMLDivElement>) {
    if (mode !== "erase") return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    const x = e.clientX - r.left, y = e.clientY - r.top;
    setDrag({ pi, x0: x, y0: y, x1: x, y1: y });
  }
  function pmove(pi: number, e: React.PointerEvent<HTMLDivElement>) {
    if (!drag || drag.pi !== pi) return;
    const r = e.currentTarget.getBoundingClientRect();
    setDrag({ ...drag, x1: e.clientX - r.left, y1: e.clientY - r.top });
  }
  function pup(pi: number) {
    if (!drag || drag.pi !== pi) return;
    const x = Math.min(drag.x0, drag.x1), y = Math.min(drag.y0, drag.y1);
    const w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0);
    setDrag(null);
    if (w < 4 || h < 4) return;
    let bg: [number, number, number] = [255, 255, 255];
    const ctx = ctxs.current[pi];
    if (ctx) {
      const d = ctx.getImageData(Math.max(0, Math.floor(x) - 3), Math.min(ctx.canvas.height - 1, Math.floor(y + h / 2)), 1, 1).data;
      bg = [d[0], d[1], d[2]];
    }
    setPages((all) => all.map((pg, i) => (i !== pi ? pg : { ...pg, erases: [...pg.erases, { id: Date.now(), x, y, w, h, bg }] })));
  }
  function undoErase() {
    let bestPi = -1, bestId = -1;
    for (let pi = 0; pi < pages.length; pi++) for (const er of pages[pi].erases) if (er.id > bestId) { bestId = er.id; bestPi = pi; }
    if (bestPi < 0) return;
    setPages((all) => all.map((pg, i) => (i !== bestPi ? pg : { ...pg, erases: pg.erases.filter((er) => er.id !== bestId) })));
  }

  async function save() {
    if (!file) return;
    setBusy(true); setError("");
    try {
      const doc = await PDFDocument.load(await file.arrayBuffer());
      doc.registerFontkit(fontkit);
      const cache = new Map<string, PDFFont>();
      const getFont = async (b: Box): Promise<PDFFont> => {
        const def = FONTS[b.fam] ?? FONTS.sans;
        if (!def.id) {
          const name = FONT_NAMES[def.key][(b.bold ? 1 : 0) + (b.italic ? 2 : 0)];
          if (!cache.has(name)) cache.set(name, await doc.embedFont(name));
          return cache.get(name)!;
        }
        const w = b.bold && def.weights.includes(700) ? 700 : 400;
        const it = b.italic && def.italic;
        const urls = [fontUrl(def, w, it), ...(w === 700 && it ? [fontUrl(def, 400, true)] : [])];
        for (const url of urls) {
          if (cache.has(url)) return cache.get(url)!;
          const res = await fetch(url).catch(() => null);
          if (res?.ok) {
            const f = await doc.embedFont(await res.arrayBuffer(), { subset: true });
            cache.set(url, f);
            return f;
          }
        }
        throw new Error(`FONT:The font ${def.label} could not be downloaded. Check your connection or choose another font.`);
      };
      const docPages = doc.getPages();
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        const page = docPages[i];
        const vx0 = p.view[0], vy1 = p.view[3]; // page box origin, so offset or cropped pages still line up
        for (const er of p.erases) {
          page.drawRectangle({
            x: vx0 + er.x / p.scale, y: vy1 - (er.y + er.h) / p.scale, width: er.w / p.scale, height: er.h / p.scale,
            color: rgb(er.bg[0] / 255, er.bg[1] / 255, er.bg[2] / 255),
          });
        }
        for (const b of p.boxes) {
          if (!isChanged(b)) continue;
          const size = b.fs / p.scale;
          const x = vx0 + b.left / p.scale;
          const y = vy1 - b.base / p.scale;
          if (!b.isNew) {
            const osize = b.ofs / p.scale; // cover the original text, whatever size it had
            page.drawRectangle({
              x: x - 2, y: y - osize * 0.3, width: b.w / p.scale + 4, height: osize * 1.45,
              color: rgb(b.bg[0] / 255, b.bg[1] / 255, b.bg[2] / 255),
            });
          }
          if (b.text.trim()) {
            const font = await getFont(b);
            const def = FONTS[b.fam] ?? FONTS.sans;
            if (def.id) {
              const known = new Set(font.getCharacterSet());
              for (const ch of b.text) {
                if (!/\s/.test(ch) && !known.has(ch.codePointAt(0)!)) throw new Error(`FONT:${def.label} cannot draw the character "${ch}". Choose another font or remove it.`);
              }
            }
            const color = hexToRgb(b.color);
            page.drawText(b.text, { x, y, size, font, color });
            if (b.underline) {
              const lw = font.widthOfTextAtSize(b.text, size);
              page.drawLine({ start: { x, y: y - size * 0.12 }, end: { x: x + lw, y: y - size * 0.12 }, thickness: Math.max(0.5, size * 0.06), color });
            }
          }
        }
      }
      download(await doc.save(), "edited.pdf");
    } catch (e) {
      if (e instanceof Error && e.message.startsWith("FONT:")) { setError(e.message.slice(5)); setBusy(false); return; }
      setError("The PDF could not be saved. Your text may contain characters that the standard fonts cannot draw. Use plain Latin letters, numbers and common symbols.");
    }
    setBusy(false);
  }

  const modeBtn = (m: "edit" | "add" | "erase", label: string) => (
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
            <div className="sticky top-20 z-10 mb-6 border border-line bg-white px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                {modeBtn("edit", "Edit text")}
                {modeBtn("add", "Add text")}
                {modeBtn("erase", "Erase area")}
                <span className="mr-auto text-sm text-ink/70">
                  {mode === "edit" ? "Click any text on the page to change it." : mode === "add" ? "Click an empty spot on the page to type new text." : "Drag a box over anything you want to remove."}
                  {mode === "erase" && <button onClick={undoErase} className="ml-3 rounded-sm border border-line bg-white px-3 py-1 text-ink hover:border-accent">Undo last erase</button>}
                </span>
                <button onClick={save} disabled={busy} className="rounded-sm bg-accent px-5 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-40">
                  {busy ? "Saving…" : "Download PDF"}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-sm">
                {selBox ? (
                  <>
                    <select aria-label="Font" value={selBox.fam} onChange={(e) => pickFont(e.target.value)} className="max-w-44 rounded-sm border border-line bg-white px-2 py-1">
                      {FONT_GROUPS.map((g) => (
                        <optgroup key={g} label={g}>
                          {FONT_LIST.filter((f) => f.group === g).map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                        </optgroup>
                      ))}
                    </select>
                    <label className="flex items-center gap-1">Size
                      <input type="number" min={4} max={200} value={Math.round(selBox.fs / pages[sel!.pi].scale)} onChange={(e) => setSize(Number(e.target.value))} className="w-16 rounded-sm border border-line bg-white px-2 py-1" />
                    </label>
                    <button aria-label="Bold" disabled={!canBold} aria-pressed={selBox.bold} onClick={() => fmt({ bold: !selBox.bold })} className={`w-8 rounded-sm border py-1 font-bold disabled:opacity-30 ${selBox.bold ? "border-navy bg-navy text-white" : "border-line bg-white"}`}>B</button>
                    <button aria-label="Italic" disabled={!canItalic} aria-pressed={selBox.italic} onClick={() => fmt({ italic: !selBox.italic })} className={`w-8 rounded-sm border py-1 italic disabled:opacity-30 ${selBox.italic ? "border-navy bg-navy text-white" : "border-line bg-white"}`}>I</button>
                    <button aria-label="Underline" aria-pressed={selBox.underline} onClick={() => fmt({ underline: !selBox.underline })} className={`w-8 rounded-sm border py-1 underline ${selBox.underline ? "border-navy bg-navy text-white" : "border-line bg-white"}`}>U</button>
                    <label className="flex items-center gap-1">Color
                      <input type="color" value={selBox.color} onChange={(e) => fmt({ color: e.target.value })} className="h-8 w-10 cursor-pointer border border-line bg-white p-0.5" />
                    </label>
                    <button onClick={del} className="rounded-sm border border-line bg-white px-3 py-1 hover:border-red-700 hover:text-red-700">Delete text</button>
                    {!selBox.isNew && <button onClick={reset} className="rounded-sm border border-line bg-white px-3 py-1 hover:border-accent">Reset line</button>}
                  </>
                ) : (
                  <span className="text-ink/60">Click a line of text to change its font, size, color or style, or to delete it.</span>
                )}
              </div>
            </div>
            <p className="mb-6 text-sm text-ink/70">
              Edited text uses standard fonts (Helvetica, Times or Courier), so it can look slightly different from the original.
            </p>
            {pages.map((p, pi) => (
              <div
                key={pi} onClick={(e) => addBox(pi, e)}
                onPointerDown={(e) => pdown(pi, e)} onPointerMove={(e) => pmove(pi, e)} onPointerUp={() => pup(pi)}
                className={`relative mx-auto mb-8 border border-line shadow-md ${mode === "add" ? "cursor-text" : mode === "erase" ? "cursor-crosshair" : ""}`}
                style={{ width: p.w, height: p.h, backgroundImage: `url(${p.img})`, backgroundSize: "100% 100%", touchAction: mode === "erase" ? "none" : "auto" }}
              >
                {p.erases.map((er) => (
                  <div key={er.id} className="pointer-events-none absolute" style={{ left: er.x, top: er.y, width: er.w, height: er.h, background: `rgb(${er.bg.join(",")})` }} />
                ))}
                {drag?.pi === pi && (
                  <div className="pointer-events-none absolute border border-dashed border-accent bg-white/60"
                    style={{ left: Math.min(drag.x0, drag.x1), top: Math.min(drag.y0, drag.y1), width: Math.abs(drag.x1 - drag.x0), height: Math.abs(drag.y1 - drag.y0) }} />
                )}
                {p.boxes.map((b) => {
                  const visible = b.isNew || isChanged(b) || focus === b.id;
                  const selected = sel?.pi === pi && sel.id === b.id;
                  return (
                    <input
                      key={b.id} value={b.text} autoFocus={b.isNew && !b.text} aria-label="Page text"
                      onChange={(e) => patch(pi, b.id, { text: e.target.value })}
                      onFocus={() => { setFocus(b.id); setSel({ pi, id: b.id }); }}
                      onBlur={() => { setFocus(null); if (b.isNew && !b.text.trim()) { remove(pi, b.id); setSel(null); } }}
                      className={`absolute m-0 border-0 p-0 outline-offset-0 hover:outline hover:outline-1 hover:outline-gold ${selected ? "outline outline-2 outline-gold" : ""}`}
                      style={{
                        left: b.left, top: b.top, height: b.h, lineHeight: `${b.h}px`, fontSize: b.fs,
                        width: Math.min(p.w - b.left, Math.max(b.w + 6, b.text.length * b.fs * 0.5)),
                        fontFamily: (FONTS[b.fam] ?? FONTS.sans).css, pointerEvents: mode === "erase" ? "none" : "auto",
                        fontWeight: b.bold ? 700 : 400, fontStyle: b.italic ? "italic" : "normal",
                        textDecoration: b.underline ? "underline" : "none",
                        color: visible ? b.color : "transparent", caretColor: b.color,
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
