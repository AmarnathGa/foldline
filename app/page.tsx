import Link from "next/link";
import ToolIcon from "@/components/ToolIcon";
import { TOOLS } from "@/lib/site";

const FAQ = [
  ["Are my files uploaded to a server?", "No. The tools run in your browser, so your files stay on your device. The OCR tool downloads language data the first time you use it, but your documents are never sent anywhere."],
  ["Is it really free?", "Yes. There is no account to create and no fee to use the tools."],
  ["Does it work on my phone?", "Yes, in any modern mobile browser. Very large files can be slow on older phones."],
  ["How accurate is the OCR tool?", "It works best on sharp, printed text. Blurry photos and handwriting give weaker results."],
];

const REASONS = [
  ["Private by design", "Files are processed on your device, not on our servers."],
  ["No account needed", "Open a tool, add your file, download the result."],
  ["Works everywhere", "Use it on a phone, tablet or computer, with nothing to install."],
];

export default function Home() {
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  return (
    <div className="mx-auto max-w-5xl px-5 pt-8">
      <section
        className="relative border-b-4 border-gold bg-navy px-6 py-14 text-white sm:px-12 sm:py-20"
        style={{ clipPath: "polygon(0 0, calc(100% - 72px) 0, 100% 72px, 100% 100%, 0 100%)" }}
      >
        <div className="absolute right-0 top-0 h-[72px] w-[72px] bg-gold" style={{ clipPath: "polygon(0 0, 100% 100%, 0 100%)" }} aria-hidden="true" />
        <h1 className="max-w-2xl text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          Edit PDFs without uploading them.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-white/80">
          Click any text in your PDF to change it, add new text, or erase what you don't need. Every tool runs inside your browser, so your documents stay on your device.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/edit-pdf" className="rounded-sm bg-gold px-6 py-3 font-semibold text-navy hover:brightness-110">Edit a PDF</Link>
          <a href="#tools" className="rounded-sm border border-white/40 px-6 py-3 font-semibold hover:border-gold hover:text-gold">See all tools</a>
        </div>
      </section>

      <section id="tools" className="scroll-mt-28 pt-16">
        <h2 className="text-3xl font-bold tracking-tight">Choose a tool</h2>
        <ul className="mt-6 grid border-l border-t border-line sm:grid-cols-2">
          {TOOLS.map((t) => (
            <li key={t.slug} className="border-b border-r border-line bg-white">
              <Link href={`/${t.slug}`} className="flex h-full gap-4 p-6 hover:bg-paper">
                <ToolIcon slug={t.slug} />
                <span>
                  <span className="block text-xl font-semibold">{t.title}</span>
                  <span className="mt-1 block text-ink/70">{t.desc}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="pt-16">
        <h2 className="text-3xl font-bold tracking-tight">Why people use it</h2>
        <div className="mt-6 grid gap-8 sm:grid-cols-3">
          {REASONS.map(([h, p]) => (
            <div key={h} className="border-t-2 border-accent pt-4">
              <h3 className="text-lg font-semibold">{h}</h3>
              <p className="mt-2 text-ink/70">{p}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="pt-16">
        <h2 className="text-3xl font-bold tracking-tight">Questions</h2>
        <div className="mt-6 divide-y divide-line border-y border-line bg-white">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group px-5 py-4">
              <summary className="cursor-pointer text-lg font-semibold">{q}</summary>
              <p className="mt-2 max-w-2xl text-ink/70">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
    </div>
  );
}
