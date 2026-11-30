"use client";
import { useRef, useState } from "react";

type Props = { accept: string; multiple?: boolean; label: string; onFiles: (files: File[]) => void };

export default function Dropzone({ accept, multiple = false, label, onFiles }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const exts = accept.split(",").map((s) => s.trim().toLowerCase());

  function handle(list: FileList | null) {
    if (!list) return;
    const files = Array.from(list).filter((f) => exts.some((e) => f.name.toLowerCase().endsWith(e)));
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); handle(e.dataTransfer.files); }}
      className={`cursor-pointer rounded-sm border-2 border-dashed px-6 py-14 text-center text-lg transition-colors ${
        over ? "border-accent bg-white" : "border-line bg-white/60 hover:border-accent"
      }`}
    >
      {label}
      <input
        ref={input} type="file" accept={accept} multiple={multiple} className="hidden"
        onChange={(e) => { handle(e.target.files); e.target.value = ""; }}
      />
    </div>
  );
}
