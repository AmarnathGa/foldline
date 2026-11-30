import { TOOLS } from "@/lib/site";

export default function ToolShell({ slug, children }: { slug: string; children: React.ReactNode }) {
  const tool = TOOLS.find((t) => t.slug === slug)!;
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="text-4xl font-bold tracking-tight">{tool.title}</h1>
      <p className="mt-3 mb-8 text-lg text-ink/70">{tool.desc}</p>
      {children}
      <section className="mt-16 border-t border-line pt-8">
        <h2 className="text-xl font-semibold">How it works</h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-ink/80">
          {tool.how.map((s) => <li key={s}>{s}</li>)}
        </ol>
        <p className="mt-6 text-ink/80">
          Your files are processed inside your browser. They are never uploaded to a server.
        </p>
      </section>
    </div>
  );
}
