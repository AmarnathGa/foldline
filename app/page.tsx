import Link from "next/link";
import { TOOLS } from "@/lib/site";

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-16">
      <h1 className="max-w-2xl text-5xl font-bold leading-tight tracking-tight">
        Edit PDFs without uploading them.
      </h1>
      <p className="mt-5 max-w-xl text-lg text-ink/70">
        Every tool runs inside your browser, so your documents stay on your device. Free, with no sign-up.
      </p>
      <ul className="mt-14 divide-y divide-line border-y border-line">
        {TOOLS.map((t) => (
          <li key={t.slug}>
            <Link href={`/${t.slug}`} className="flex flex-col gap-1 py-6 hover:text-accent sm:flex-row sm:items-baseline sm:gap-8">
              <span className="text-2xl font-semibold sm:w-64">{t.title}</span>
              <span className="text-ink/70">{t.desc}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
