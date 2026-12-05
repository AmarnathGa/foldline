"use client";
import { useEffect, useRef, useState } from "react";
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import { ErrorText } from "@/components/ui";

const CORE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd";
const MAX_MB = 500;
const MAX_LAYERS = 6;
const MAX_COVERS = 6;

type Anim = "none" | "fade" | "slide-left" | "slide-right" | "slide-up" | "slide-down" | "scroll-left" | "scroll-right" | "scroll-up";
type Shape = "rect" | "rounded" | "circle" | "ellipse" | "square" | "heart" | "star" | "hex" | "triangle";
type Layer = {
  id: number; kind: "text" | "image"; shape: Shape;
  text: string; font: string; fsPct: number; bold: boolean; italic: boolean; color: string;
  bg: boolean; bgColor: string; outline: boolean; imgPct: number;
  x: number; y: number; from: number; to: number; anim: Anim; animDur: number;
  asset: string; pw: number; ph: number; // rendered picture and its size in video pixels
};
type Cover = { id: number; x: number; y: number; w: number; h: number; mode: "color" | "blur"; color: string; from: number; to: number };
type Range = [number, number];

const FONTS: [string, string][] = [
  ["Arial", "Arial, Helvetica, sans-serif"], ["Georgia", "Georgia, serif"], ["Times New Roman", "'Times New Roman', serif"],
  ["Verdana", "Verdana, sans-serif"], ["Trebuchet", "'Trebuchet MS', sans-serif"], ["Impact", "Impact, sans-serif"],
  ["Courier New", "'Courier New', monospace"], ["Comic Sans", "'Comic Sans MS', cursive"],
];
const ANIMS: [Anim, string][] = [
  ["none", "No animation"], ["fade", "Fade in and out"], ["slide-left", "Slide in from the left"], ["slide-right", "Slide in from the right"],
  ["slide-up", "Slide up from the bottom"], ["slide-down", "Drop in from the top"],
  ["scroll-left", "Scroll right to left (ticker)"], ["scroll-right", "Scroll left to right"], ["scroll-up", "Scroll up (credits roll)"],
];
const SHAPES: [Shape, string][] = [
  ["rect", "Original"], ["rounded", "Rounded corners"], ["circle", "Circle"], ["ellipse", "Oval"], ["square", "Square"],
  ["heart", "Heart"], ["star", "Star"], ["hex", "Hexagon"], ["triangle", "Triangle"],
];
const SQUARE_SHAPES: Shape[] = ["circle", "square", "heart", "star", "hex", "triangle"];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const n = (v: number) => String(Math.round(v * 1000) / 1000);
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

function renderText(l: Layer, vh: number) {
  const fs = Math.max(8, Math.round((l.fsPct / 100) * vh));
  const font = `${l.italic ? "italic " : ""}${l.bold ? "bold " : ""}${fs}px ${l.font}`;
  const lines = (l.text || " ").split("\n");
  const m = document.createElement("canvas").getContext("2d")!;
  m.font = font;
  const lw = Math.max(...lines.map((s) => m.measureText(s).width));
  const pad = Math.round(fs * (l.bg ? 0.35 : 0.2));
  const lh = Math.round(fs * 1.25);
  const w = Math.max(2, Math.ceil(lw) + pad * 2), h = lh * lines.length + pad * 2;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  if (l.bg) { g.globalAlpha = 0.75; g.fillStyle = l.bgColor; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
  g.font = font; g.textBaseline = "middle"; g.lineJoin = "round";
  lines.forEach((s, i) => {
    const y = pad + lh * i + lh / 2;
    if (l.outline) { g.strokeStyle = "#000"; g.lineWidth = Math.max(2, fs * 0.14); g.strokeText(s, pad, y); }
    g.fillStyle = l.color; g.fillText(s, pad, y);
  });
  return { asset: c.toDataURL("image/png"), pw: w, ph: h };
}

function shapePath(g: CanvasRenderingContext2D, s: Shape, w: number, h: number) {
  g.beginPath();
  const poly = (pts: [number, number][]) => pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (s === "circle" || s === "ellipse") g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (s === "rounded") g.roundRect(0, 0, w, h, Math.min(w, h) * 0.18);
  else if (s === "triangle") poly([[w / 2, 0], [w, h], [0, h]]);
  else if (s === "hex") poly([0, 1, 2, 3, 4, 5].map((i) => [w / 2 + (w / 2) * Math.cos((i * Math.PI) / 3), h / 2 + (h / 2) * Math.sin((i * Math.PI) / 3)] as [number, number]));
  else if (s === "star") poly(Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.22 : 0.5, a = -Math.PI / 2 + (i * Math.PI) / 5;
    return [w / 2 + w * r * Math.cos(a) * 1.0, h / 2 + h * r * Math.sin(a) * 1.0] as [number, number];
  }));
  else if (s === "heart") {
    g.moveTo(w / 2, h * 0.95);
    g.bezierCurveTo(-w * 0.15, h * 0.55, w * 0.05, h * 0.02, w / 2, h * 0.3);
    g.bezierCurveTo(w * 0.95, h * 0.02, w * 1.15, h * 0.55, w / 2, h * 0.95);
  } else g.rect(0, 0, w, h);
  g.closePath();
}

function renderImage(img: HTMLImageElement, l: Layer, vw: number) {
  const pw = Math.max(2, Math.round((l.imgPct / 100) * vw));
  const ph = SQUARE_SHAPES.includes(l.shape) ? pw : Math.max(2, Math.round((pw * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement("canvas");
  c.width = pw; c.height = ph;
  const g = c.getContext("2d")!;
  shapePath(g, l.shape, pw, ph);
  g.clip();
  const k = Math.max(pw / img.naturalWidth, ph / img.naturalHeight); // fill the shape, cropping the overflow
  const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
  g.drawImage(img, (pw - dw) / 2, (ph - dh) / 2, dw, dh);
  return { asset: c.toDataURL("image/png"), pw, ph };
}

// Where a layer is at time t, in video pixels (live preview)
function motion(l: Layer, t: number, vw: number, vh: number) {
  if (t < l.from || t > l.to) return null;
  const X = l.x * vw, Y = l.y * vh;
  const p = clamp((t - l.from) / l.animDur), q = clamp((l.to - t) / l.animDur);
  const f = clamp((t - l.from) / Math.max(0.1, l.to - l.from));
  let x = X, y = Y, a = 1;
  if (l.anim === "fade") a = Math.min(p, q);
  else if (l.anim === "slide-left") x = -l.pw + (X + l.pw) * p;
  else if (l.anim === "slide-right") x = vw - (vw - X) * p;
  else if (l.anim === "slide-up") y = vh - (vh - Y) * p;
  else if (l.anim === "slide-down") y = -l.ph + (Y + l.ph) * p;
  else if (l.anim === "scroll-left") x = vw - (vw + l.pw) * f;
  else if (l.anim === "scroll-right") x = -l.pw + (vw + l.pw) * f;
  else if (l.anim === "scroll-up") y = vh - (vh + l.ph) * f;
  return { x, y, a };
}

// The same movement as ffmpeg expressions (export)
function overlayFilter(l: Layer, vw: number, vh: number) {
  const X = n(l.x * vw), Y = n(l.y * vh), S = n(l.from), E = n(l.to);
  const P = `min(1,max(0,(t-${S})/${n(l.animDur)}))`;
  const F = `min(1,max(0,(t-${S})/${n(l.to - l.from)}))`;
  let x = X, y = Y;
  if (l.anim === "slide-left") x = `-w+(${X}+w)*${P}`;
  else if (l.anim === "slide-right") x = `W-(W-${X})*${P}`;
  else if (l.anim === "slide-up") y = `H-(H-${Y})*${P}`;
  else if (l.anim === "slide-down") y = `-h+(${Y}+h)*${P}`;
  else if (l.anim === "scroll-left") x = `W-(W+w)*${F}`;
  else if (l.anim === "scroll-right") x = `-w+(W+w)*${F}`;
  else if (l.anim === "scroll-up") y = `H-(H+h)*${F}`;
  return `overlay=x='${x}':y='${y}':enable='between(t,${S},${E})'`;
}

// Parts of the video that stay after "keep only" and "delete" choices
function keptSegments(dur: number, keep: Range | null, cuts: Range[]): Range[] {
  let segs: Range[] = [keep ?? [0, dur]];
  for (const [a, b] of cuts) {
    const next: Range[] = [];
    for (const [s, e] of segs) {
      if (b <= s || a >= e) next.push([s, e]);
      else { if (a > s) next.push([s, a]); if (b < e) next.push([b, e]); }
    }
    segs = next;
  }
  return segs.filter(([s, e]) => e - s > 0.05).sort((x, y) => x[0] - y[0]);
}

export default function VideoOverlayPage() {
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const ffRef = useRef<FFmpeg | null>(null);
  const imgs = useRef(new Map<number, HTMLImageElement>());
  const nextId = useRef(1);
  const drag = useRef<{ kind: "layer" | "cover"; id: number; sx: number; sy: number; ox: number; oy: number } | null>(null);
  const segsRef = useRef<Range[]>([]);
  const skipRef = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [dur, setDur] = useState(0);
  const [dims, setDims] = useState({ vw: 1280, vh: 720 });
  const [layers, setLayers] = useState<Layer[]>([]);
  const [covers, setCovers] = useState<Cover[]>([]);
  const [selId, setSelId] = useState<number | null>(null);
  const [selCov, setSelCov] = useState<number | null>(null);
  const [cuts, setCuts] = useState<Range[]>([]);
  const [keep, setKeep] = useState<Range | null>(null);
  const [rs, setRs] = useState(0);
  const [re, setRe] = useState(0);
  const [crop, setCrop] = useState({ l: 0, r: 0, t: 0, b: 0 });
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [outH, setOutH] = useState("orig");
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  const { vw, vh } = dims;
  const segs = keptSegments(dur, keep, cuts);
  const edited = cuts.length > 0 || keep !== null;
  useEffect(() => { segsRef.current = segs; skipRef.current = edited; });
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result); }, [result]);
  useEffect(() => () => { ffRef.current?.terminate(); }, []);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const v = video.current;
      if (v) {
        setNow(v.currentTime); setPlaying(!v.paused);
        if (!v.paused && skipRef.current) { // preview skips the deleted parts
          const t = v.currentTime, ss = segsRef.current;
          if (!ss.some(([s, e]) => t >= s - 0.03 && t < e)) {
            const nx = ss.find(([s]) => s > t);
            if (nx) v.currentTime = nx[0]; else v.pause();
          }
        }
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [file]);

  const sel = layers.find((l) => l.id === selId) ?? null;
  const selC = covers.find((c) => c.id === selCov) ?? null;
  const ext = (file?.name.split(".").pop() ?? "mp4").replace(/[^a-z0-9]/gi, "").toLowerCase() || "mp4";

  function pick(f: File) {
    setError(""); setResult("");
    if (f.size > MAX_MB * 1024 * 1024) { setError(`This video is larger than ${MAX_MB} MB, which is too big for in-browser editing.`); return; }
    imgs.current.clear();
    setLayers([]); setCovers([]); setCuts([]); setKeep(null); setCrop({ l: 0, r: 0, t: 0, b: 0 }); setSelId(null); setSelCov(null);
    setFile(f); setUrl(URL.createObjectURL(f));
  }

  const draw = (l: Layer): Layer => {
    if (l.kind === "text") return { ...l, ...renderText(l, vh) };
    const img = imgs.current.get(l.id);
    return img ? { ...l, ...renderImage(img, l, vw) } : l;
  };
  const patch = (id: number, p: Partial<Layer>) => setLayers((ls) => ls.map((l) => (l.id === id ? draw({ ...l, ...p }) : l)));
  const patchC = (id: number, p: Partial<Cover>) => setCovers((cs) => cs.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const base = (kind: "text" | "image", id: number): Layer => ({
    id, kind, shape: "rect", text: "Your text here", font: FONTS[0][1], fsPct: 7, bold: true, italic: false, color: "#ffffff",
    bg: false, bgColor: "#000000", outline: true, imgPct: 30, x: 0.1, y: 0.75,
    from: clamp(now, 0, Math.max(0, dur - 0.5)), to: Math.min(dur, now + 5), anim: "fade", animDur: 0.6, asset: "", pw: 0, ph: 0,
  });

  function addText() {
    if (layers.length >= MAX_LAYERS) { setError(`You can add up to ${MAX_LAYERS} text and image layers.`); return; }
    const l = draw(base("text", nextId.current++));
    setLayers((ls) => [...ls, l]); setSelId(l.id); setSelCov(null); setError("");
  }
  function addImage(f: File | undefined) {
    if (!f) return;
    if (layers.length >= MAX_LAYERS) { setError(`You can add up to ${MAX_LAYERS} text and image layers.`); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const id = nextId.current++;
        imgs.current.set(id, img);
        const l = draw({ ...base("image", id), anim: "none", y: 0.05 });
        setLayers((ls) => [...ls, l]); setSelId(id); setSelCov(null); setError("");
      };
      img.onerror = () => setError("That image could not be read. Use a PNG, JPG or WebP file.");
      img.src = String(reader.result);
    };
    reader.readAsDataURL(f);
  }
  function addCover() {
    if (covers.length >= MAX_COVERS) { setError(`You can add up to ${MAX_COVERS} cover areas.`); return; }
    const c: Cover = { id: nextId.current++, x: 0.2, y: 0.4, w: 0.6, h: 0.12, mode: "color", color: "#000000", from: 0, to: dur };
    setCovers((cs) => [...cs, c]); setSelCov(c.id); setSelId(null); setError("");
  }
  function matchBackground(c: Cover) {
    const v = video.current;
    if (!v) return;
    const cv = document.createElement("canvas");
    cv.width = vw; cv.height = vh;
    const g = cv.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(v, 0, 0, vw, vh);
    const d = g.getImageData(clamp(Math.round(c.x * vw) - 6, 0, vw - 1), clamp(Math.round((c.y + c.h / 2) * vh), 0, vh - 1), 1, 1).data;
    patchC(c.id, { color: "#" + [d[0], d[1], d[2]].map((x) => x.toString(16).padStart(2, "0")).join("") });
  }
  const remove = (id: number) => { imgs.current.delete(id); setLayers((ls) => ls.filter((l) => l.id !== id)); setSelId(null); };

  function onDown(e: React.PointerEvent<HTMLElement>, kind: "layer" | "cover", id: number, x: number, y: number) {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (kind === "layer") { setSelId(id); setSelCov(null); } else { setSelCov(id); setSelId(null); }
    drag.current = { kind, id, sx: e.clientX, sy: e.clientY, ox: x, oy: y };
  }
  function onMove(e: React.PointerEvent<HTMLElement>) {
    const d = drag.current, r = stage.current?.getBoundingClientRect();
    if (!d || !r) return;
    const x = d.ox + (e.clientX - d.sx) / r.width, y = d.oy + (e.clientY - d.sy) / r.height;
    if (d.kind === "layer") patch(d.id, { x: clamp(x), y: clamp(y) });
    else { const c = covers.find((k) => k.id === d.id); if (c) patchC(d.id, { x: clamp(x, 0, 1 - c.w), y: clamp(y, 0, 1 - c.h) }); }
  }

  const preset = (A: number | null) => {
    if (A === null) { setCrop({ l: 0, r: 0, t: 0, b: 0 }); return; }
    if (A < vw / vh) { const m = (1 - (A * vh) / vw) / 2; setCrop({ l: m, r: m, t: 0, b: 0 }); }
    else { const m = (1 - vw / (A * vh)) / 2; setCrop({ l: 0, r: 0, t: m, b: m }); }
  };

  async function getFF() {
    if (ffRef.current) return ffRef.current;
    const { FFmpeg } = await import("@ffmpeg/ffmpeg");
    const { toBlobURL } = await import("@ffmpeg/util");
    const ff = new FFmpeg();
    ff.on("progress", ({ progress }) => setPct(clamp(Math.round(progress * 100), 0, 100)));
    setStatus("Loading the video engine (about 30 MB, first time only)…");
    await ff.load({
      coreURL: await toBlobURL(`${CORE}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${CORE}/ffmpeg-core.wasm`, "application/wasm"),
    });
    ffRef.current = ff;
    return ff;
  }

  async function hasAudio(ff: FFmpeg, name: string) {
    let found = false;
    const on = ({ message }: { message: string }) => { if (/Stream #\d+:\d+.*Audio:/.test(message)) found = true; };
    ff.on("log", on);
    await ff.exec(["-i", name, "-t", "0.1", "-f", "null", "-"]).catch(() => 0);
    ff.off("log", on);
    return found;
  }

  const cropped = crop.l + crop.r + crop.t + crop.b > 0.001;
  const trimmed = edited && !(segs.length === 1 && segs[0][0] <= 0.01 && segs[0][1] >= dur - 0.05);

  async function run() {
    if (!file || !(layers.length || covers.length || trimmed || cropped)) return;
    if (!segs.length) { setError("Everything has been deleted. Reset the cuts to keep some video."); return; }
    setBusy(true); setError(""); setPct(0); setResult("");
    const inName = `input.${ext}`;
    const names = [inName, "out.mp4"];
    try {
      const ff = await getFF();
      const { fetchFile } = await import("@ffmpeg/util");
      setStatus("Reading your video…");
      await ff.writeFile(inName, await fetchFile(file));
      const audioIn = await hasAudio(ff, inName);
      const args = ["-i", inName];
      const parts: string[] = [];
      let last = "0:v";

      covers.forEach((c, i) => { // 1. cover or blur the areas that hide the old text
        const x = clamp(Math.round(c.x * vw), 0, vw - 4), y = clamp(Math.round(c.y * vh), 0, vh - 4);
        const w = clamp(Math.round(c.w * vw), 2, vw - x), h = clamp(Math.round(c.h * vh), 2, vh - y);
        const en = `enable='between(t,${n(c.from)},${n(c.to)})'`;
        if (c.mode === "color") {
          parts.push(`[${last}]drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=0x${c.color.slice(1)}:t=fill:${en}[c${i}]`);
        } else {
          const r = Math.max(1, Math.min(20, Math.floor(Math.min(w, h) / 2) - 1));
          parts.push(`[${last}]split[ca${i}][cb${i}]`, `[cb${i}]crop=${w}:${h}:${x}:${y},boxblur=${r}:3[cx${i}]`, `[ca${i}][cx${i}]overlay=${x}:${y}:${en}[c${i}]`);
        }
        last = `c${i}`;
      });

      for (let i = 0; i < layers.length; i++) { // 2. text and image layers
        const l = layers[i];
        const name = `layer${i}.png`;
        names.push(name);
        await ff.writeFile(name, await fetchFile(l.asset));
        args.push("-loop", "1", "-framerate", "25", "-t", String(dur), "-i", name);
        const fade = l.anim === "fade"
          ? `,fade=t=in:st=${n(l.from)}:d=${n(l.animDur)}:alpha=1,fade=t=out:st=${n(Math.max(l.from, l.to - l.animDur))}:d=${n(l.animDur)}:alpha=1`
          : "";
        parts.push(`[${i + 1}:v]format=rgba${fade}[l${i}]`, `[${last}][l${i}]${overlayFilter(l, vw, vh)}[v${i}]`);
        last = `v${i}`;
      }

      let audioMap: string[] = ["-map", "0:a?", "-c:a", ["mp4", "mov", "m4v"].includes(ext) ? "copy" : "aac"];
      if (trimmed) { // 3. delete parts / keep only a part
        const k = segs.length;
        if (k > 1) {
          parts.push(`[${last}]split=${k}${segs.map((_, i) => `[vs${i}]`).join("")}`);
          if (audioIn) parts.push(`[0:a]asplit=${k}${segs.map((_, i) => `[as${i}]`).join("")}`);
        }
        segs.forEach(([s, e], i) => {
          parts.push(`[${k > 1 ? `vs${i}` : last}]trim=${n(s)}:${n(e)},setpts=PTS-STARTPTS[vt${i}]`);
          if (audioIn) parts.push(`[${k > 1 ? `as${i}` : "0:a"}]atrim=${n(s)}:${n(e)},asetpts=PTS-STARTPTS[at${i}]`);
        });
        const ins = segs.map((_, i) => `[vt${i}]${audioIn ? `[at${i}]` : ""}`).join("");
        if (k > 1) parts.push(`${ins}concat=n=${k}:v=1:a=${audioIn ? 1 : 0}[vc]${audioIn ? "[aout]" : ""}`);
        last = k > 1 ? "vc" : "vt0";
        audioMap = audioIn ? ["-map", k > 1 ? "[aout]" : "[at0]", "-c:a", "aac", "-b:a", "160k"] : ["-an"];
      }

      if (cropped) { // 4. crop the frame
        const wf = n(1 - crop.l - crop.r), hf = n(1 - crop.t - crop.b);
        parts.push(`[${last}]crop=trunc(iw*${wf}/2)*2:trunc(ih*${hf}/2)*2:trunc(iw*${n(crop.l)}/2)*2:trunc(ih*${n(crop.t)}/2)*2[vk]`);
        last = "vk";
      }
      const size = outH === "orig" ? "scale=trunc(iw/2)*2:trunc(ih/2)*2" : `scale=-2:${outH}`;
      parts.push(`[${last}]${size},format=yuv420p[vout]`);

      setStatus("Processing your video. Re-encoding in the browser takes a while, so please keep this tab open.");
      const out = ["-map", "[vout]", ...(audioMap[0] === "-an" ? ["-an"] : audioMap),
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "22", "-t", String(dur), "-movflags", "+faststart", "out.mp4"];
      const code = await ff.exec([...args, "-filter_complex", parts.join(";"), ...out]);
      if (code !== 0) throw new Error("ffmpeg failed");
      const data = (await ff.readFile("out.mp4")) as Uint8Array;
      setResult(URL.createObjectURL(new Blob([data as BlobPart], { type: "video/mp4" })));
      for (const f of names) await ff.deleteFile(f).catch(() => {});
    } catch {
      ffRef.current?.terminate();
      ffRef.current = null;
      setError("The video could not be processed. It may be too large or too long for your browser's memory. Try a shorter clip, a smaller output size, or fewer edits at once.");
    }
    setStatus(""); setBusy(false);
  }

  const field = "rounded-sm border border-line bg-white px-2 py-1";
  const lbl = "flex flex-col gap-1 text-sm font-semibold";
  const btn = `${field} text-sm hover:border-accent`;
  const panel = "mt-4 border border-line bg-white p-4";
  const chip = "rounded-sm border border-line bg-paper px-2 py-1 text-sm hover:border-red-700";
  const outLen = segs.reduce((a, [s, e]) => a + e - s, 0);

  return (
    <ToolShell slug="video-overlay" wide>
      {!file ? (
        <>
          <Dropzone accept=".mp4,.mov,.m4v,.webm,.mkv,.avi" label="Choose a video or drop it here" onFiles={(f) => pick(f[0])} />
          <ErrorText>{error}</ErrorText>
        </>
      ) : (
        <>
          <div ref={stage} className="relative mx-auto max-w-3xl select-none overflow-hidden bg-black">
            <video
              ref={video} src={url} controls className="block w-full"
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                setDur(v.duration); setRs(0); setRe(v.duration); setDims({ vw: v.videoWidth || 1280, vh: v.videoHeight || 720 });
              }}
            />
            {covers.map((c) => {
              const inWin = now >= c.from && now <= c.to;
              if (playing && !inWin) return null;
              return (
                <div
                  key={c.id} onPointerDown={(e) => onDown(e, "cover", c.id, c.x, c.y)} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }}
                  style={{
                    position: "absolute", left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%`,
                    background: c.mode === "color" ? c.color : "rgba(255,255,255,0.1)", backdropFilter: c.mode === "blur" ? "blur(10px)" : undefined,
                    opacity: inWin ? 1 : 0.4, cursor: "move", touchAction: "none", pointerEvents: playing ? "none" : "auto",
                    outline: c.id === selCov && !playing ? "2px dashed #c9a24a" : "1px dashed rgba(255,255,255,0.6)",
                  }}
                />
              );
            })}
            {layers.map((l) => {
              if (!l.asset) return null;
              const inWin = now >= l.from && now <= l.to;
              const st = playing ? motion(l, now, vw, vh) : inWin ? { x: l.x * vw, y: l.y * vh, a: 1 } : l.id === selId ? { x: l.x * vw, y: l.y * vh, a: 0.35 } : null;
              if (!st) return null;
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={l.id} src={l.asset} alt="" draggable={false}
                  onPointerDown={(e) => onDown(e, "layer", l.id, l.x, l.y)} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }}
                  style={{
                    position: "absolute", left: `${(st.x / vw) * 100}%`, top: `${(st.y / vh) * 100}%`, width: `${(l.pw / vw) * 100}%`,
                    opacity: st.a, cursor: "move", touchAction: "none", pointerEvents: playing ? "none" : "auto",
                    outline: l.id === selId && !playing ? "2px dashed #c9a24a" : "none",
                  }}
                />
              );
            })}
            {cropped && (
              <>
                <div className="pointer-events-none absolute inset-x-0 top-0 bg-black/60" style={{ height: `${crop.t * 100}%` }} />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/60" style={{ height: `${crop.b * 100}%` }} />
                <div className="pointer-events-none absolute bg-black/60" style={{ left: 0, width: `${crop.l * 100}%`, top: `${crop.t * 100}%`, bottom: `${crop.b * 100}%` }} />
                <div className="pointer-events-none absolute bg-black/60" style={{ right: 0, width: `${crop.r * 100}%`, top: `${crop.t * 100}%`, bottom: `${crop.b * 100}%` }} />
              </>
            )}
          </div>
          <p className="mt-2 text-center text-sm text-ink/70">
            Pause the video, then drag anything on it to place it. Press play to preview.{" "}
            <button className="underline" onClick={() => { setFile(null); setUrl(""); setLayers([]); setCovers([]); setResult(""); }}>Choose another video</button>
          </p>

          <div className={panel}>
            <h2 className="text-lg font-semibold">1. Cut or keep part of the video</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label className={lbl}>From: {clock(rs)}
                <input type="range" min={0} max={dur} step={0.1} value={rs} onChange={(e) => { const v = Math.min(Number(e.target.value), re - 0.1); setRs(v); if (video.current) video.current.currentTime = v; }} />
                <button type="button" className={`${btn} w-fit font-normal`} onClick={() => setRs(Math.min(now, re - 0.1))}>Use current position</button>
              </label>
              <label className={lbl}>To: {clock(re)}
                <input type="range" min={0} max={dur} step={0.1} value={re} onChange={(e) => { const v = Math.max(Number(e.target.value), rs + 0.1); setRe(v); if (video.current) video.current.currentTime = v; }} />
                <button type="button" className={`${btn} w-fit font-normal`} onClick={() => setRe(Math.max(now, rs + 0.1))}>Use current position</button>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button className={btn} onClick={() => re - rs >= 0.1 && setCuts((c) => [...c, [rs, re]])}>Delete this part</button>
              <button className={btn} onClick={() => re - rs >= 0.1 && setKeep([rs, re])}>Keep only this part</button>
              {edited && <button className={btn} onClick={() => { setCuts([]); setKeep(null); }}>Undo all cuts</button>}
              {keep && <button className={chip} onClick={() => setKeep(null)}>Keeping {clock(keep[0])} to {clock(keep[1])} ✕</button>}
              {cuts.map((c, i) => <button key={i} className={chip} onClick={() => setCuts((cs) => cs.filter((_, k) => k !== i))}>Deleted {clock(c[0])} to {clock(c[1])} ✕</button>)}
            </div>
            {edited && <p className="mt-2 text-sm text-ink/70">The final video will be {clock(outLen)} long. The preview skips the deleted parts. Text and image times below always refer to the original video.</p>}
          </div>

          <div className={panel}>
            <h2 className="text-lg font-semibold">2. Crop the picture</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={btn} onClick={() => preset(null)}>Original</button>
              <button className={btn} onClick={() => preset(1)}>Square 1:1</button>
              <button className={btn} onClick={() => preset(9 / 16)}>Vertical 9:16</button>
              <button className={btn} onClick={() => preset(4 / 5)}>Portrait 4:5</button>
              <button className={btn} onClick={() => preset(16 / 9)}>Wide 16:9</button>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              {(["l", "r", "t", "b"] as const).map((k) => (
                <label key={k} className={lbl}>
                  {{ l: "Left", r: "Right", t: "Top", b: "Bottom" }[k]}: {Math.round(crop[k] * 100)}%
                  <input type="range" min={0} max={0.45} step={0.01} value={crop[k]} onChange={(e) => setCrop((c) => ({ ...c, [k]: Number(e.target.value) }))} />
                </label>
              ))}
            </div>
          </div>

          <div className={panel}>
            <h2 className="text-lg font-semibold">3. Cover old text or an area</h2>
            <p className="mt-1 text-sm text-ink/70">Hide text or an object already in the video, then add your own text on top. Only edit videos you own or have permission to change.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button className={btn} onClick={addCover}>+ Cover an area</button>
              {covers.map((c, i) => (
                <button key={c.id} onClick={() => { setSelCov(c.id); setSelId(null); }} className={`rounded-sm border px-3 py-1 text-sm ${c.id === selCov ? "border-navy bg-navy text-white" : "border-line bg-white"}`}>Cover {i + 1}</button>
              ))}
            </div>
            {selC && (
              <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className={lbl}>Hide with
                  <select className={field} value={selC.mode} onChange={(e) => patchC(selC.id, { mode: e.target.value as "color" | "blur" })}>
                    <option value="color">A solid color</option>
                    <option value="blur">Blur</option>
                  </select>
                </label>
                {selC.mode === "color" && (
                  <div className="flex items-end gap-2">
                    <label className={lbl}>Color<input type="color" value={selC.color} onChange={(e) => patchC(selC.id, { color: e.target.value })} className="h-8 w-10 border border-line p-0.5" /></label>
                    <button className={btn} onClick={() => matchBackground(selC)}>Match the background</button>
                  </div>
                )}
                <label className={lbl}>Width: {Math.round(selC.w * 100)}%
                  <input type="range" min={0.03} max={1} step={0.01} value={selC.w} onChange={(e) => patchC(selC.id, { w: Number(e.target.value), x: clamp(selC.x, 0, 1 - Number(e.target.value)) })} />
                </label>
                <label className={lbl}>Height: {Math.round(selC.h * 100)}%
                  <input type="range" min={0.03} max={1} step={0.01} value={selC.h} onChange={(e) => patchC(selC.id, { h: Number(e.target.value), y: clamp(selC.y, 0, 1 - Number(e.target.value)) })} />
                </label>
                <div className="flex flex-wrap items-end gap-2">
                  <label className={lbl}>From (s)
                    <input type="number" min={0} max={dur} step={0.1} value={n(selC.from)} className={`${field} w-24 font-normal`} onChange={(e) => patchC(selC.id, { from: clamp(Number(e.target.value), 0, selC.to) })} />
                  </label>
                  <label className={lbl}>To (s)
                    <input type="number" min={0} max={dur} step={0.1} value={n(selC.to)} className={`${field} w-24 font-normal`} onChange={(e) => patchC(selC.id, { to: clamp(Number(e.target.value), selC.from, dur) })} />
                  </label>
                  <button className={btn} onClick={() => patchC(selC.id, { from: 0, to: dur })}>Whole video</button>
                </div>
                <button className={`${btn} w-fit self-end hover:!border-red-700 hover:text-red-700`} onClick={() => { setCovers((cs) => cs.filter((c) => c.id !== selC.id)); setSelCov(null); }}>Delete cover</button>
              </div>
            )}
          </div>

          <div className={panel}>
            <h2 className="text-lg font-semibold">4. Add your own text and images</h2>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button className={btn} onClick={addText}>+ Add text</button>
              <label className={`${btn} cursor-pointer`}>
                + Add image
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { addImage(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {layers.map((l, i) => (
                <button key={l.id} onClick={() => { setSelId(l.id); setSelCov(null); }} className={`rounded-sm border px-3 py-1 text-sm ${l.id === selId ? "border-navy bg-navy text-white" : "border-line bg-white"}`}>
                  {l.kind === "text" ? `Text ${i + 1}` : `Image ${i + 1}`}
                </button>
              ))}
            </div>
            {sel && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {sel.kind === "text" ? (
                  <>
                    <label className={`${lbl} sm:col-span-2 lg:col-span-3`}>Text
                      <textarea rows={2} value={sel.text} onChange={(e) => patch(sel.id, { text: e.target.value })} className={`${field} font-normal`} />
                    </label>
                    <label className={lbl}>Font
                      <select className={field} value={sel.font} onChange={(e) => patch(sel.id, { font: e.target.value })}>
                        {FONTS.map(([name, css]) => <option key={name} value={css}>{name}</option>)}
                      </select>
                    </label>
                    <label className={lbl}>Size: {sel.fsPct}%
                      <input type="range" min={2} max={20} step={0.5} value={sel.fsPct} onChange={(e) => patch(sel.id, { fsPct: Number(e.target.value) })} />
                    </label>
                    <div className="flex flex-wrap items-end gap-2">
                      <button className={`${btn} font-bold ${sel.bold ? "!border-navy !bg-navy text-white" : ""}`} onClick={() => patch(sel.id, { bold: !sel.bold })}>B</button>
                      <button className={`${btn} italic ${sel.italic ? "!border-navy !bg-navy text-white" : ""}`} onClick={() => patch(sel.id, { italic: !sel.italic })}>I</button>
                      <label className={lbl}>Color<input type="color" value={sel.color} onChange={(e) => patch(sel.id, { color: e.target.value })} className="h-8 w-10 border border-line p-0.5" /></label>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={sel.outline} onChange={(e) => patch(sel.id, { outline: e.target.checked })} /> Dark outline (easier to read)
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={sel.bg} onChange={(e) => patch(sel.id, { bg: e.target.checked })} /> Background box
                      <input type="color" value={sel.bgColor} onChange={(e) => patch(sel.id, { bgColor: e.target.value })} className="h-7 w-9 border border-line p-0.5" />
                    </label>
                  </>
                ) : (
                  <>
                    <label className={lbl}>Shape
                      <select className={field} value={sel.shape} onChange={(e) => patch(sel.id, { shape: e.target.value as Shape })}>
                        {SHAPES.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
                      </select>
                    </label>
                    <label className={lbl}>Width: {sel.imgPct}% of the video
                      <input type="range" min={5} max={100} step={1} value={sel.imgPct} onChange={(e) => patch(sel.id, { imgPct: Number(e.target.value) })} />
                    </label>
                  </>
                )}
                <label className={lbl}>Animation
                  <select className={field} value={sel.anim} onChange={(e) => patch(sel.id, { anim: e.target.value as Anim })}>
                    {ANIMS.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
                  </select>
                </label>
                {["fade", "slide-left", "slide-right", "slide-up", "slide-down"].includes(sel.anim) && (
                  <label className={lbl}>Animation time: {sel.animDur}s
                    <input type="range" min={0.2} max={2} step={0.1} value={sel.animDur} onChange={(e) => patch(sel.id, { animDur: Number(e.target.value) })} />
                  </label>
                )}
                <div className="flex flex-wrap items-end gap-2">
                  <label className={lbl}>Shows from (s)
                    <input type="number" min={0} max={dur} step={0.1} value={n(sel.from)} className={`${field} w-24 font-normal`}
                      onChange={(e) => { const v = clamp(Number(e.target.value), 0, dur); patch(sel.id, { from: v, to: Math.max(sel.to, Math.min(dur, v + 0.5)) }); }} />
                  </label>
                  <button className={btn} onClick={() => patch(sel.id, { from: clamp(now, 0, sel.to - 0.5) })}>Use now ({clock(now)})</button>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className={lbl}>Until (s)
                    <input type="number" min={0} max={dur} step={0.1} value={n(sel.to)} className={`${field} w-24 font-normal`}
                      onChange={(e) => patch(sel.id, { to: clamp(Number(e.target.value), sel.from + 0.5, dur) })} />
                  </label>
                  <button className={btn} onClick={() => patch(sel.id, { to: clamp(now, sel.from + 0.5, dur) })}>Use now ({clock(now)})</button>
                </div>
                <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-3">
                  <button className={btn} onClick={() => patch(sel.id, { x: 0.03 })}>Left</button>
                  <button className={btn} onClick={() => patch(sel.id, { x: (1 - sel.pw / vw) / 2 })}>Center</button>
                  <button className={btn} onClick={() => patch(sel.id, { x: 1 - sel.pw / vw - 0.03 })}>Right</button>
                  <button className={btn} onClick={() => patch(sel.id, { y: 0.03 })}>Top</button>
                  <button className={btn} onClick={() => patch(sel.id, { y: (1 - sel.ph / vh) / 2 })}>Middle</button>
                  <button className={btn} onClick={() => patch(sel.id, { y: 1 - sel.ph / vh - 0.05 })}>Bottom</button>
                  <button className={`${btn} ml-auto hover:!border-red-700 hover:text-red-700`} onClick={() => remove(sel.id)}>Delete layer</button>
                </div>
              </div>
            )}
          </div>

          <ErrorText>{error}</ErrorText>
          <div className="mt-4 flex flex-wrap items-end gap-4">
            <label className={lbl}>Output size
              <select className={field} value={outH} onChange={(e) => setOutH(e.target.value)}>
                <option value="orig">Original ({vw}×{vh})</option>
                <option value="720">720p (faster)</option>
                <option value="480">480p (fastest)</option>
              </select>
            </label>
            <button onClick={run} disabled={busy || !(layers.length || covers.length || trimmed || cropped)} className="rounded-sm bg-accent px-6 py-3 font-semibold text-white hover:brightness-110 disabled:opacity-40">
              {busy ? "Working…" : "Export video"}
            </button>
          </div>
          <p className="mt-2 text-sm text-ink/70">
            These edits re-encode the video at high quality. For long or HD videos this can take several minutes, so choose 720p and use shorter clips where you can.
          </p>
          {busy && <p className="mt-3 text-ink/70" aria-live="polite">{status} {pct > 0 && `${pct}%`}</p>}
        </>
      )}

      {result && (
        <div className="mt-8 border-t border-line pt-6">
          <h2 className="mb-3 text-xl font-semibold">Your video is ready</h2>
          <video src={result} controls className="w-full max-w-3xl bg-black" />
          <a href={result} download="edited-video.mp4" className="mt-4 inline-block rounded-sm bg-accent px-6 py-3 font-semibold text-white hover:brightness-110">Download video</a>
        </div>
      )}
    </ToolShell>
  );
}
