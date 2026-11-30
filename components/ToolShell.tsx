import Link from "next/link";
import { TOOLS } from "@/lib/site";
import ToolIcon from "./ToolIcon";

export default function ToolShell({ slug, children, wide = false }: { slug: string; children: React.ReactNode; wide?: boolean }) {
  const tool = TOOLS.find((t) => t.slug === slug)!;
  const others = TOOLS.filter((t) => t.slug !== slug);
  return (
    <div className={`mx-auto px-5 py-10 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
      <p className="text-sm text-ink/60">
        <Link href="/" className="hover:text-accent">Home</Link> / {tool.title}
      </p>
      <div className="mt-5 flex items-center gap-4">
        <ToolIcon slug={slug} size={52} />
        <h1 className="text-4xl font-bold tracking-tight">{tool.title}</h1>
      </div>
      <p className="mt-3 mb-8 text-lg text-ink/70">{tool.desc}</p>
      {children}
      <section className="mt-16 border-t border-line pt-8">
        <h2 className="text-xl font-semibold">How it works</h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-ink/80">
          {tool.how.map((s) => <li key={s}>{s}</li>)}
        </ol>
        <p className="mt-6 border-l-4 border-accent bg-white px-4 py-3 text-ink/80">
          Your files are processed inside your browser and are never uploaded to a server.
        </p>
      </section>
      <section className="mt-12">
        <h2 className="text-xl font-semibold">More PDF tools</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {others.map((t) => (
            <li key={t.slug}>
              <Link href={`/${t.slug}`} className="inline-block rounded-sm border border-line bg-white px-3 py-2 text-sm hover:border-accent hover:text-accent">
                {t.title}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
