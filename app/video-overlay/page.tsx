"use client";
import { useEffect, useRef, useState } from "react";
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import { ErrorText } from "@/components/ui";

const CORE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd";
const MAX_MB = 500;
const MAX_LAYERS = 6;

type Anim = "none" | "fade" | "slide-left" | "slide-right" | "slide-up" | "slide-down" | "scroll-left" | "scroll-right" | "scroll-up";
type Layer = {
  id: number; kind: "text" | "image";
  text: string; font: string; fsPct: number; bold: boolean; italic: boolean; color: string;
  bg: boolean; bgColor: string; outline: boolean; imgPct: number;
  x: number; y: number; from: number; to: number; anim: Anim; animDur: number;
  asset: string; pw: number; ph: number; // rendered picture and its size in video pixels
};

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
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const n = (v: number) => String(Math.round(v * 1000) / 1000);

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

function renderImage(img: HTMLImageElement, l: Layer, vw: number) {
  const pw = Math.max(2, Math.round((l.imgPct / 100) * vw));
  const ph = Math.max(2, Math.round((pw * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement("canvas");
  c.width = pw; c.height = ph;
  c.getContext("2d")!.drawImage(img, 0, 0, pw, ph);
  return { asset: c.toDataURL("image/png"), pw, ph };
}

// Where a layer is at time t, in video pixels (used for the live preview)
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

// The same movement written as ffmpeg expressions (used for the export)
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

export default function VideoOverlayPage() {
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const ffRef = useRef<FFmpeg | null>(null);
  const imgs = useRef(new Map<number, HTMLImageElement>());
  const nextId = useRef(1);
  const drag = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [dur, setDur] = useState(0);
  const [dims, setDims] = useState({ vw: 1280, vh: 720 });
  const [layers, setLayers] = useState<Layer[]>([]);
  const [selId, setSelId] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [outH, setOutH] = useState("orig");
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result); }, [result]);
  useEffect(() => () => { ffRef.current?.terminate(); }, []);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const v = video.current;
      if (v) { setNow(v.currentTime); setPlaying(!v.paused); }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [file]);

  const { vw, vh } = dims;
  const sel = layers.find((l) => l.id === selId) ?? null;
  const ext = (file?.name.split(".").pop() ?? "mp4").replace(/[^a-z0-9]/gi, "").toLowerCase() || "mp4";

  function pick(f: File) {
    setError(""); setResult("");
    if (f.size > MAX_MB * 1024 * 1024) { setError(`This video is larger than ${MAX_MB} MB, which is too big for in-browser editing.`); return; }
    imgs.current.clear(); setLayers([]); setSelId(null);
    setFile(f); setUrl(URL.createObjectURL(f));
  }

  const draw = (l: Layer): Layer => {
    if (l.kind === "text") return { ...l, ...renderText(l, vh) };
    const img = imgs.current.get(l.id);
    return img ? { ...l, ...renderImage(img, l, vw) } : l;
  };
  const patch = (id: number, p: Partial<Layer>) => setLayers((ls) => ls.map((l) => (l.id === id ? draw({ ...l, ...p }) : l)));
  const base = (kind: "text" | "image", id: number): Layer => ({
    id, kind, text: "Your text here", font: FONTS[0][1], fsPct: 7, bold: true, italic: false, color: "#ffffff",
    bg: false, bgColor: "#000000", outline: true, imgPct: 30, x: 0.1, y: 0.75,
    from: clamp(now, 0, Math.max(0, dur - 0.5)), to: Math.min(dur, now + 5), anim: "fade", animDur: 0.6, asset: "", pw: 0, ph: 0,
  });

  function addText() {
    if (layers.length >= MAX_LAYERS) { setError(`You can add up to ${MAX_LAYERS} layers.`); return; }
    const l = draw(base("text", nextId.current++));
    setLayers((ls) => [...ls, l]); setSelId(l.id); setError("");
  }
  function addImage(f: File | undefined) {
    if (!f) return;
    if (layers.length >= MAX_LAYERS) { setError(`You can add up to ${MAX_LAYERS} layers.`); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const id = nextId.current++;
        imgs.current.set(id, img);
        const l = draw({ ...base("image", id), anim: "none", y: 0.05 });
        setLayers((ls) => [...ls, l]); setSelId(id); setError("");
      };
      img.onerror = () => setError("That image could not be read. Use a PNG, JPG or WebP file.");
      img.src = String(reader.result);
    };
    reader.readAsDataURL(f);
  }
  const remove = (id: number) => { imgs.current.delete(id); setLayers((ls) => ls.filter((l) => l.id !== id)); setSelId(null); };

  function onDown(e: React.PointerEvent<HTMLImageElement>, l: Layer) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelId(l.id);
    drag.current = { id: l.id, sx: e.clientX, sy: e.clientY, ox: l.x, oy: l.y };
  }
  function onMove(e: React.PointerEvent<HTMLImageElement>) {
    const d = drag.current, r = stage.current?.getBoundingClientRect();
    if (!d || !r) return;
    patch(d.id, { x: clamp(d.ox + (e.clientX - d.sx) / r.width), y: clamp(d.oy + (e.clientY - d.sy) / r.height) });
  }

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

  async function run() {
    if (!file || !layers.length) return;
    setBusy(true); setError(""); setPct(0); setResult("");
    const inName = `input.${ext}`;
    const names = [inName, "out.mp4"];
    try {
      const ff = await getFF();
      const { fetchFile } = await import("@ffmpeg/util");
      setStatus("Reading your video…");
      await ff.writeFile(inName, await fetchFile(file));
      const args = ["-i", inName];
      const parts: string[] = [];
      let last = "0:v";
      for (let i = 0; i < layers.length; i++) {
        const l = layers[i];
        const name = `layer${i}.png`;
        names.push(name);
        await ff.writeFile(name, await fetchFile(l.asset));
        args.push("-loop", "1", "-framerate", "25", "-t", String(dur), "-i", name);
        const fade = l.anim === "fade"
          ? `,fade=t=in:st=${n(l.from)}:d=${n(l.animDur)}:alpha=1,fade=t=out:st=${n(Math.max(l.from, l.to - l.animDur))}:d=${n(l.animDur)}:alpha=1`
          : "";
        parts.push(`[${i + 1}:v]format=rgba${fade}[l${i}]`);
        parts.push(`[${last}][l${i}]${overlayFilter(l, vw, vh)}[v${i}]`);
        last = `v${i}`;
      }
      const size = outH === "orig" ? "scale=trunc(iw/2)*2:trunc(ih/2)*2" : `scale=-2:${outH}`;
      parts.push(`[${last}]${size},format=yuv420p[vout]`);
      const audio = ["mp4", "mov", "m4v"].includes(ext) ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "160k"];
      setStatus("Adding your text and images. Re-encoding in the browser takes a while, so please keep this tab open.");
      const code = await ff.exec([
        ...args, "-filter_complex", parts.join(";"), "-map", "[vout]", "-map", "0:a?",
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "22", ...audio, "-t", String(dur), "-movflags", "+faststart", "out.mp4",
      ]);
      if (code !== 0) throw new Error("ffmpeg failed");
      const data = (await ff.readFile("out.mp4")) as Uint8Array;
      setResult(URL.createObjectURL(new Blob([data as BlobPart], { type: "video/mp4" })));
      for (const f of names) await ff.deleteFile(f).catch(() => {});
    } catch {
      ffRef.current?.terminate();
      ffRef.current = null;
      setError("The video could not be processed. It may be too large or too long for your browser's memory. Try a shorter clip, a smaller output size, or fewer layers.");
    }
    setStatus(""); setBusy(false);
  }

  const field = "rounded-sm border border-line bg-white px-2 py-1";
  const lbl = "flex flex-col gap-1 text-sm font-semibold";
  const btn = `${field} text-sm hover:border-accent`;
  const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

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
                setDur(v.duration); setDims({ vw: v.videoWidth || 1280, vh: v.videoHeight || 720 });
              }}
            />
            {layers.map((l) => {
              if (!l.asset) return null;
              const inWindow = now >= l.from && now <= l.to;
              const st = playing ? motion(l, now, vw, vh) : inWindow ? { x: l.x * vw, y: l.y * vh, a: 1 } : l.id === selId ? { x: l.x * vw, y: l.y * vh, a: 0.35 } : null;
              if (!st) return null;
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={l.id} src={l.asset} alt="" draggable={false}
                  onPointerDown={(e) => onDown(e, l)} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }}
                  style={{
                    position: "absolute", left: `${(st.x / vw) * 100}%`, top: `${(st.y / vh) * 100}%`, width: `${(l.pw / vw) * 100}%`,
                    opacity: st.a, cursor: "move", touchAction: "none", pointerEvents: playing ? "none" : "auto",
                    outline: l.id === selId && !playing ? "2px dashed #c9a24a" : "none",
                  }}
                />
              );
            })}
          </div>
          <p className="mt-2 text-center text-sm text-ink/70">
            Pause the video, then drag a layer to place it. Press play to preview the animation.{" "}
            <button className="underline" onClick={() => { setFile(null); setUrl(""); setLayers([]); setResult(""); }}>Choose another video</button>
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button className={btn} onClick={addText}>+ Add text</button>
            <label className={`${btn} cursor-pointer`}>
              + Add image
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { addImage(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {layers.map((l, i) => (
              <button key={l.id} onClick={() => setSelId(l.id)} className={`rounded-sm border px-3 py-1 text-sm ${l.id === selId ? "border-navy bg-navy text-white" : "border-line bg-white"}`}>
                {l.kind === "text" ? `Text ${i + 1}` : `Image ${i + 1}`}
              </button>
            ))}
          </div>
          <ErrorText>{error}</ErrorText>

          {sel && (
            <div className="mt-4 grid gap-4 border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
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
                <label className={lbl}>Width: {sel.imgPct}% of the video
                  <input type="range" min={5} max={100} step={1} value={sel.imgPct} onChange={(e) => patch(sel.id, { imgPct: Number(e.target.value) })} />
                </label>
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

          <div className="mt-4 flex flex-wrap items-end gap-4">
            <label className={lbl}>Output size
              <select className={field} value={outH} onChange={(e) => setOutH(e.target.value)}>
                <option value="orig">Original ({vw}×{vh})</option>
                <option value="720">720p (faster)</option>
                <option value="480">480p (fastest)</option>
              </select>
            </label>
            <button onClick={run} disabled={busy || !layers.length} className="rounded-sm bg-accent px-6 py-3 font-semibold text-white hover:brightness-110 disabled:opacity-40">
              {busy ? "Working…" : "Export video"}
            </button>
          </div>
          <p className="mt-2 text-sm text-ink/70">
            Adding text and images re-encodes the video (at high quality). For long or HD videos this can take several minutes, so trim your clip first and choose 720p to speed it up.
          </p>
          {busy && <p className="mt-3 text-ink/70" aria-live="polite">{status} {pct > 0 && `${pct}%`}</p>}
        </>
      )}

      {result && (
        <div className="mt-8 border-t border-line pt-6">
          <h2 className="mb-3 text-xl font-semibold">Your video is ready</h2>
          <video src={result} controls className="w-full max-w-3xl bg-black" />
          <a href={result} download="video-with-overlays.mp4" className="mt-4 inline-block rounded-sm bg-accent px-6 py-3 font-semibold text-white hover:brightness-110">Download video</a>
        </div>
      )}
    </ToolShell>
  );
}
