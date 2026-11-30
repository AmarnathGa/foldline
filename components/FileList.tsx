"use client";

export default function FileList({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  if (!files.length) return null;
  const move = (i: number, d: number) => {
    const next = [...files];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const btn = "rounded-sm border border-line px-3 py-1 text-sm hover:border-accent disabled:opacity-30";
  return (
    <ul className="mt-6 divide-y divide-line border-y border-line bg-white">
      {files.map((f, i) => (
        <li key={f.name + i} className="flex items-center gap-3 px-4 py-3">
          <span className="min-w-0 flex-1 truncate">{f.name}</span>
          <span className="text-sm text-ink/60">{Math.max(1, Math.round(f.size / 1024))} KB</span>
          <button className={btn} disabled={i === 0} onClick={() => move(i, -1)}>Up</button>
          <button className={btn} disabled={i === files.length - 1} onClick={() => move(i, 1)}>Down</button>
          <button className={btn} onClick={() => onChange(files.filter((_, k) => k !== i))}>Remove</button>
        </li>
      ))}
    </ul>
  );
}
