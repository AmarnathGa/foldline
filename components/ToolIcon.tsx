const GLYPHS: Record<string, string> = {
  "merge-pdf": "M5 7h5l4 5-4 5H5M14 12h6",
  "split-pdf": "M4 12h6l4-5h6M10 12l4 5h6",
  "images-to-pdf": "M4 6h16v12H4zM4 16l5-5 4 4 3-3 4 4",
  "watermark-pdf": "M7 18l5-12 5 12M9 14h6",
  "edit-pdf": "M5 19l1-4 9-9 3 3-9 9zM13 8l3 3",
  "video-editor": "M4 6h11v12H4zM15 10l5-3v10l-5-3",
  "video-overlay": "M4 6h16v12H4zM8 15h8M8 11h5",
  ocr: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10",
};

export default function ToolIcon({ slug, size = 44 }: { slug: string; size?: number }) {
  return (
    <svg width={size} height={(size * 48) / 40} viewBox="0 0 40 48" fill="none" aria-hidden="true" className="shrink-0 text-accent">
      <path d="M4 2h22l10 10v34H4z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M26 2v10h10z" fill="currentColor" />
      <g transform="translate(8 19)" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={GLYPHS[slug] ?? "M6 12h12"} />
      </g>
    </svg>
  );
}
