"use client";
import { useState } from "react";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import { Action, ErrorText } from "@/components/ui";
import { download } from "@/lib/pdf";

type Run = { text: string; bold: boolean; italic: boolean };
type Seg = { text: string; font: PDFFont; x: number };
type Line = Seg[];
type Fonts = { reg: PDFFont; bold: PDFFont; ital: PDFFont; bi: PDFFont };
type Opts = { serif: boolean; size: "a4" | "letter"; margin: number; numbers: boolean };

const PAGES = { a4: [595.28, 841.89], letter: [612, 792] } as const;
const pickFont = (f: Fonts, b: boolean, i: boolean) => (b ? (i ? f.bi : f.bold) : i ? f.ital : f.reg);

// Turns an HTML node into styled runs of text
function runsOf(node: Node, bold = false, italic = false, out: Run[] = []): Run[] {
  node.childNodes.forEach((ch) => {
    if (ch.nodeType === 3) {
      const t = (ch.textContent ?? "").replace(/\s+/g, " ");
      if (t) out.push({ text: t, bold, italic });
    } else if (ch instanceof HTMLElement) {
      const tag = ch.tagName.toLowerCase();
      if (tag === "br") out.push({ text: "\n", bold, italic });
      else if (["ul", "ol", "table", "img"].includes(tag)) return; // drawn as their own blocks
      else runsOf(ch, bold || tag === "strong" || tag === "b", italic || tag === "em" || tag === "i", out);
    }
  });
  return out;
}

async function convert(file: File, o: Opts) {
  const mod = await import("mammoth/mammoth.browser");
  const mammoth = mod.default ?? mod;
  const res = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  const body = new DOMParser().parseFromString(res.value, "text/html").body;

  const pdf = await PDFDocument.create();
  pdf.setTitle(file.name.replace(/\.docx$/i, ""));
  const S = StandardFonts;
  const names = o.serif ? [S.TimesRoman, S.TimesRomanBold, S.TimesRomanItalic, S.TimesRomanBoldItalic] : [S.Helvetica, S.HelveticaBold, S.HelveticaOblique, S.HelveticaBoldOblique];
  const fonts: Fonts = { reg: await pdf.embedFont(names[0]), bold: await pdf.embedFont(names[1]), ital: await pdf.embedFont(names[2]), bi: await pdf.embedFont(names[3]) };
  const known = new Set(fonts.reg.getCharacterSet());
  let replaced = 0, skipped = 0;
  const clean = (s: string) =>
    Array.from(s.replace(/[\u200B-\u200D\uFEFF]/g, "")).map((ch) => {
      if (known.has(ch.codePointAt(0)!) || ch === " ") return ch;
      if (/\s/.test(ch)) return " ";
      replaced++;
      return "?";
    }).join("");

  const [PW, PH] = PAGES[o.size];
  const M = o.margin, CW = PW - 2 * M;
  let page = pdf.addPage([PW, PH]);
  let y = PH - M;
  const ensure = (h: number) => { if (y - h < M) { page = pdf.addPage([PW, PH]); y = PH - M; } };

  function layout(runs: Run[], size: number, maxW: number, boldAll = false): Line[] {
    const lines: Line[] = [];
    let cur: Line = [], w = 0;
    const flush = () => { while (cur.length && cur[cur.length - 1].text === " ") cur.pop(); lines.push(cur); cur = []; w = 0; };
    for (const r of runs) {
      const font = pickFont(fonts, r.bold || boldAll, r.italic);
      if (r.text === "\n") { flush(); continue; }
      for (const tok of clean(r.text).match(/\S+|\s+/g) ?? []) {
        if (/^\s+$/.test(tok)) {
          if (!cur.length) continue;
          cur.push({ text: " ", font, x: w }); w += font.widthOfTextAtSize(" ", size);
          continue;
        }
        const tw = font.widthOfTextAtSize(tok, size);
        if (w + tw > maxW && cur.length) flush();
        if (tw > maxW) { // a single very long word: break it
          let chunk = "";
          for (const ch of tok) {
            if (chunk && font.widthOfTextAtSize(chunk + ch, size) > maxW - w) { cur.push({ text: chunk, font, x: w }); flush(); chunk = ""; }
            chunk += ch;
          }
          if (chunk) { cur.push({ text: chunk, font, x: w }); w += font.widthOfTextAtSize(chunk, size); }
          continue;
        }
        cur.push({ text: tok, font, x: w }); w += tw;
      }
    }
    if (cur.length) flush();
    return lines;
  }

  function drawLines(lines: Line[], x: number, size: number, lh: number) {
    for (const ln of lines) {
      ensure(lh);
      for (const s of ln) if (s.text !== " ") page.drawText(s.text, { x: x + s.x, y: y - size, size, font: s.font, color: rgb(0, 0, 0) });
      y -= lh;
    }
  }

  function para(runs: Run[], size: number, indent = 0, bullet?: string, bold = false, after = 6) {
    const lines = layout(runs, size, CW - indent, bold);
    if (!lines.length) return;
    ensure(size * 1.35);
    if (bullet) page.drawText(clean(bullet), { x: M + indent - 14, y: y - size, size, font: fonts.reg });
    drawLines(lines, M + indent, size, size * 1.35);
    y -= after;
  }

  function list(el: Element, level: number) {
    let i = 0;
    for (const li of Array.from(el.children)) {
      if (li.tagName.toLowerCase() !== "li") continue;
      i++;
      para(runsOf(li), 11, 22 + level * 18, el.tagName.toLowerCase() === "ol" ? `${i}.` : "•", false, 3);
      li.querySelectorAll(":scope > ul, :scope > ol").forEach((sub) => list(sub, level + 1));
    }
    y -= 3;
  }

  function table(tb: Element) {
    const rows = Array.from(tb.querySelectorAll("tr"));
    const cols = Math.max(1, ...rows.map((r) => r.children.length));
    const cw = CW / cols, size = 10, lh = size * 1.3, pad = 4;
    for (const r of rows) {
      const cells = Array.from(r.children) as HTMLElement[];
      const laid = cells.map((c) => layout(runsOf(c), size, cw - 2 * pad, c.tagName.toLowerCase() === "th"));
      const h = Math.max(1, ...laid.map((l) => l.length)) * lh + 2 * pad;
      ensure(h);
      const top = y;
      laid.forEach((lines, ci) => {
        const x0 = M + ci * cw;
        page.drawRectangle({ x: x0, y: top - h, width: cw, height: h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 });
        lines.forEach((ln, li) => ln.forEach((s) => { if (s.text !== " ") page.drawText(s.text, { x: x0 + pad + s.x, y: top - pad - size - li * lh, size, font: s.font }); }));
      });
      y = top - h;
    }
    y -= 8;
  }

  async function image(src: string) {
    try {
      const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const m = /^data:image\/(png|jpe?g);base64,/i.exec(src);
      let img;
      if (m) {
        const data = bytes(src.slice(m[0].length));
        img = m[1].toLowerCase() === "png" ? await pdf.embedPng(data) : await pdf.embedJpg(data);
      } else {
        const el = new Image();
        el.src = src;
        await el.decode();
        const cv = document.createElement("canvas");
        cv.width = el.naturalWidth; cv.height = el.naturalHeight;
        cv.getContext("2d")!.drawImage(el, 0, 0);
        img = await pdf.embedPng(bytes(cv.toDataURL("image/png").split(",")[1]));
      }
      let w = img.width * 0.75, h = img.height * 0.75;
      const k = Math.min(1, CW / w, (PH - 2 * M) / h);
      w *= k; h *= k;
      ensure(h);
      page.drawImage(img, { x: M, y: y - h, width: w, height: h });
      y -= h + 8;
    } catch { skipped++; }
  }

  async function block(el: Element) {
    const t = el.tagName.toLowerCase();
    if (/^h[1-6]$/.test(t)) {
      y -= 8;
      para(runsOf(el), [24, 20, 17, 15, 13, 12][Number(t[1]) - 1], 0, undefined, true, 4);
    } else if (t === "p") {
      const runs = runsOf(el);
      if (runs.every((r) => !r.text.trim() && r.text !== "\n")) y -= 6; else para(runs, 11);
      for (const im of Array.from(el.querySelectorAll("img"))) await image(im.getAttribute("src") ?? "");
    } else if (t === "ul" || t === "ol") list(el, 0);
    else if (t === "table") table(el);
    else if (t === "img") await image(el.getAttribute("src") ?? "");
    else for (const c of Array.from(el.children)) await block(c);
  }
  for (const el of Array.from(body.children)) await block(el);

  if (o.numbers) {
    const all = pdf.getPages();
    all.forEach((p, i) => {
      const t = `${i + 1} / ${all.length}`;
      p.drawText(t, { x: (PW - fonts.reg.widthOfTextAtSize(t, 9)) / 2, y: M / 2 - 4, size: 9, font: fonts.reg, color: rgb(0.4, 0.4, 0.4) });
    });
  }
  return { bytes: await pdf.save(), replaced, skipped };
}

export default function WordToPdfPage() {
  const [file, setFile] = useState<File | null>(null);
  const [serif, setSerif] = useState(false);
  const [size, setSize] = useState<"a4" | "letter">("a4");
  const [margin, setMargin] = useState(56);
  const [numbers, setNumbers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  async function run() {
    if (!file) return;
    setBusy(true); setError(""); setNote("");
    try {
      const { bytes, replaced, skipped } = await convert(file, { serif, size, margin, numbers });
      download(bytes, file.name.replace(/\.docx$/i, "") + ".pdf");
      const msgs: string[] = [];
      if (replaced) msgs.push(`${replaced} character(s) that the PDF fonts cannot draw (for example some symbols or non-Latin scripts) were replaced with "?".`);
      if (skipped) msgs.push(`${skipped} image(s) could not be included.`);
      setNote(msgs.join(" "));
    } catch {
      setError("This file could not be converted. Use a .docx file (Word 2007 or newer) that is not password-protected. Older .doc files must be saved as .docx first.");
    }
    setBusy(false);
  }

  const field = "rounded-sm border border-line bg-white px-2 py-1";
  const lbl = "flex flex-col gap-1 text-sm font-semibold";

  return (
    <ToolShell slug="word-to-pdf">
      <Dropzone accept=".docx" label={file ? `Selected: ${file.name}. Choose another file to replace it.` : "Choose a Word file (.docx) or drop it here"} onFiles={(f) => setFile(f[0])} />
      <div className="mt-6 grid gap-4 border border-line bg-white p-4 sm:grid-cols-4">
        <label className={lbl}>Font
          <select className={field} value={serif ? "serif" : "sans"} onChange={(e) => setSerif(e.target.value === "serif")}>
            <option value="sans">Helvetica (sans-serif)</option>
            <option value="serif">Times (serif)</option>
          </select>
        </label>
        <label className={lbl}>Page size
          <select className={field} value={size} onChange={(e) => setSize(e.target.value as "a4" | "letter")}>
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
          </select>
        </label>
        <label className={lbl}>Margins
          <select className={field} value={margin} onChange={(e) => setMargin(Number(e.target.value))}>
            <option value={36}>Narrow</option>
            <option value={56}>Normal</option>
            <option value={72}>Wide</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pt-6 text-sm font-semibold">
          <input type="checkbox" checked={numbers} onChange={(e) => setNumbers(e.target.checked)} /> Page numbers
        </label>
      </div>
      <ErrorText>{error}</ErrorText>
      {note && <p className="mt-4 border-l-4 border-gold bg-white px-4 py-3">{note}</p>}
      <Action disabled={!file || busy} onClick={run}>{busy ? "Converting…" : "Convert to PDF"}</Action>
      <p className="mt-4 text-sm text-ink/70">
        This converter keeps headings, paragraphs, bold and italic text, lists, tables, and pictures, with a clean standard layout. It does not keep exact fonts, colors, text alignment, headers and footers, text boxes, or page layout from Word. For a pixel-exact copy, use Word&apos;s own Save as PDF.
      </p>
    </ToolShell>
  );
}
