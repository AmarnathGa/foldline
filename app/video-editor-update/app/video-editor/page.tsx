"use client";
import { useEffect, useRef, useState } from "react";
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import ToolShell from "@/components/ToolShell";
import Dropzone from "@/components/Dropzone";
import { ErrorText } from "@/components/ui";

const CORE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd";
const MAX_MB = 500;
const MAX_GIF_SECONDS = 20;
type Format = "mp4" | "gif" | "mp3";
const MIME: Record<Format, string> = { mp4: "video/mp4", gif: "image/gif", mp3: "audio/mpeg" };
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

export default function VideoEditorPage() {
  const video = useRef<HTMLVideoElement>(null);
  const ffRef = useRef<FFmpeg | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [res, setRes] = useState("orig");
  const [rot, setRot] = useState(0);
  const [mute, setMute] = useState(false);
  const [format, setFormat] = useState<Format>("mp4");
  const [fast, setFast] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ url: string; name: string; format: Format } | null>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);
  useEffect(() => () => { ffRef.current?.terminate(); }, []);

  function pick(f: File) {
    setError(""); setResult(null);
    if (f.size > MAX_MB * 1024 * 1024) { setError(`This video is larger than ${MAX_MB} MB, which is too big for in-browser editing. Try a shorter or smaller file.`); return; }
    setFile(f);
    setUrl(URL.createObjectURL(f));
  }

  const ext = (file?.name.split(".").pop() ?? "mp4").replace(/[^a-z0-9]/gi, "").toLowerCase() || "mp4";
  const fastOk = ["mp4", "mov", "m4v"].includes(ext) && format === "mp4" && rot === 0 && res === "orig";

  async function getFF() {
    if (ffRef.current) return ffRef.current;
    const { FFmpeg } = await import("@ffmpeg/ffmpeg");
    const { toBlobURL } = await import("@ffmpeg/util");
    const ff = new FFmpeg();
    ff.on("progress", ({ progress }) => setPct(Math.min(100, Math.max(0, Math.round(progress * 100)))));
    setStatus("Loading the video engine (about 30 MB, first time only)…");
    await ff.load({
      coreURL: await toBlobURL(`${CORE}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${CORE}/ffmpeg-core.wasm`, "application/wasm"),
    });
    ffRef.current = ff;
    return ff;
  }

  async function run() {
    if (!file) return;
    const dur = Math.max(0.1, end - start);
    if (format === "gif" && dur > MAX_GIF_SECONDS) { setError(`GIFs are limited to ${MAX_GIF_SECONDS} seconds. Shorten the selection.`); return; }
    setBusy(true); setError(""); setPct(0); setResult(null);
    const inName = `input.${ext}`;
    const outName = `out.${format}`;
    try {
      const ff = await getFF();
      const { fetchFile } = await import("@ffmpeg/util");
      setStatus("Reading your video…");
      await ff.writeFile(inName, await fetchFile(file));

      const vf: string[] = [];
      if (rot === 90) vf.push("transpose=1");
      else if (rot === 270) vf.push("transpose=2");
      else if (rot === 180) vf.push("transpose=1", "transpose=1");
      if (res !== "orig") vf.push(`scale=-2:${res}`);

      const args = ["-ss", String(start), "-i", inName, "-t", String(dur)];
      if (format === "mp3") {
        args.push("-vn", "-c:a", "libmp3lame", "-q:a", "2");
      } else if (format === "gif") {
        const graph = [...vf, "fps=12", "scale='min(480,iw)':-2:flags=lanczos", "split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse"].join(",");
        args.push("-an", "-vf", graph, "-loop", "0");
      } else if (fast && fastOk) {
        args.push("-c", "copy", "-avoid_negative_ts", "make_zero");
        if (mute) args.push("-an");
      } else {
        if (res === "orig") vf.push("scale=trunc(iw/2)*2:trunc(ih/2)*2");
        args.push("-vf", vf.join(","), "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-pix_fmt", "yuv420p");
        if (mute) args.push("-an"); else args.push("-c:a", "aac", "-b:a", "128k");
        args.push("-movflags", "+faststart");
      }

      setStatus(format === "mp3" ? "Extracting audio…" : fast && fastOk && format === "mp4" ? "Cutting…" : "Processing. Re-encoding in the browser can take a while.");
      const code = await ff.exec([...args, outName]);
      if (code !== 0) throw new Error("ffmpeg failed");
      const data = (await ff.readFile(outName)) as Uint8Array;
      const blob = new Blob([data as BlobPart], { type: MIME[format] });
      setResult({ url: URL.createObjectURL(blob), name: `edited.${format}`, format });
      await ff.deleteFile(inName).catch(() => {});
      await ff.deleteFile(outName).catch(() => {});
    } catch {
      ffRef.current?.terminate();
      ffRef.current = null;
      setError("The video could not be processed. The file may be too large for your browser's memory, or its format may not be supported. Try a shorter clip or a smaller file.");
    }
    setStatus("");
    setBusy(false);
  }

  const field = "rounded-sm border border-line bg-white px-2 py-1";
  const lbl = "flex flex-col gap-1 text-sm font-semibold";

  return (
    <ToolShell slug="video-editor">
      {!file ? (
        <Dropzone accept=".mp4,.mov,.m4v,.webm,.mkv,.avi" label="Choose a video or drop it here" onFiles={(f) => pick(f[0])} />
      ) : (
        <>
          <video
            ref={video} src={url} controls className="w-full bg-black"
            onLoadedMetadata={(e) => { const d = e.currentTarget.duration; setDuration(d); setStart(0); setEnd(d); }}
          />
          <p className="mt-2 text-sm text-ink/70">{file.name} ({Math.round(file.size / 1048576)} MB). <button className="underline" onClick={() => { setFile(null); setUrl(""); setResult(null); }}>Choose another video</button></p>

          <div className="mt-6 grid gap-4 border border-line bg-white p-4 sm:grid-cols-2">
            <label className={lbl}>Start: {clock(start)}
              <input type="range" min={0} max={duration} step={0.1} value={start}
                onChange={(e) => { const v = Math.min(Number(e.target.value), end - 0.1); setStart(v); if (video.current) video.current.currentTime = v; }} />
              <button type="button" className={`${field} w-fit font-normal`} onClick={() => video.current && setStart(Math.min(video.current.currentTime, end - 0.1))}>Use current position</button>
            </label>
            <label className={lbl}>End: {clock(end)}
              <input type="range" min={0} max={duration} step={0.1} value={end}
                onChange={(e) => { const v = Math.max(Number(e.target.value), start + 0.1); setEnd(v); if (video.current) video.current.currentTime = v; }} />
              <button type="button" className={`${field} w-fit font-normal`} onClick={() => video.current && setEnd(Math.max(video.current.currentTime, start + 0.1))}>Use current position</button>
            </label>
          </div>

          <div className="mt-4 grid gap-4 border border-line bg-white p-4 sm:grid-cols-4">
            <label className={lbl}>Save as
              <select className={field} value={format} onChange={(e) => setFormat(e.target.value as Format)}>
                <option value="mp4">MP4 video</option>
                <option value="gif">GIF (up to 20 s)</option>
                <option value="mp3">MP3 audio only</option>
              </select>
            </label>
            <label className={lbl}>Size
              <select className={field} value={res} disabled={format === "mp3"} onChange={(e) => setRes(e.target.value)}>
                <option value="orig">Original</option>
                <option value="1080">1080p</option>
                <option value="720">720p</option>
                <option value="480">480p</option>
                <option value="360">360p</option>
              </select>
            </label>
            <label className={lbl}>Rotate
              <select className={field} value={rot} disabled={format === "mp3"} onChange={(e) => setRot(Number(e.target.value))}>
                <option value={0}>None</option>
                <option value={90}>90° right</option>
                <option value={180}>180°</option>
                <option value={270}>90° left</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-6 text-sm font-semibold">
              <input type="checkbox" checked={mute} disabled={format !== "mp4"} onChange={(e) => setMute(e.target.checked)} /> Remove sound
            </label>
          </div>
          {fastOk && (
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} />
              Fast mode: cut without re-encoding (very quick, but the cut can be off by a second or two)
            </label>
          )}

          <ErrorText>{error}</ErrorText>
          <button onClick={run} disabled={busy} className="mt-6 rounded-sm bg-accent px-6 py-3 font-semibold text-white hover:brightness-110 disabled:opacity-40">
            {busy ? "Working…" : "Export"}
          </button>
          {busy && <p className="mt-3 text-ink/70" aria-live="polite">{status} {pct > 0 && `${pct}%`}</p>}
        </>
      )}
      {!file && <ErrorText>{error}</ErrorText>}

      {result && (
        <div className="mt-8 border-t border-line pt-6">
          <h2 className="mb-3 text-xl font-semibold">Your file is ready</h2>
          {result.format === "mp4" && <video src={result.url} controls className="w-full bg-black" />}
          {result.format === "mp3" && <audio src={result.url} controls className="w-full" />}
          {result.format === "gif" && /* eslint-disable-next-line @next/next/no-img-element */ <img src={result.url} alt="Your GIF" className="max-w-full" />}
          <a href={result.url} download={result.name} className="mt-4 inline-block rounded-sm bg-accent px-6 py-3 font-semibold text-white hover:brightness-110">Download {result.name}</a>
        </div>
      )}
    </ToolShell>
  );
}
