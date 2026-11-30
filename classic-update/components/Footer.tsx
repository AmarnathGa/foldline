import Link from "next/link";
import { SITE, TOOLS } from "@/lib/site";

export default function Footer() {
  return (
    <footer className="mt-24 border-t-4 border-gold bg-navy text-white/80">
      <div className="mx-auto grid max-w-5xl gap-8 px-5 py-10 sm:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <p className="font-serif text-xl font-bold text-white">{SITE.name}</p>
          <p className="mt-2 max-w-xs text-sm">{SITE.tagline}. Your files stay on your device.</p>
        </div>
        <div>
          <p className="font-semibold text-white">Tools</p>
          <ul className="mt-2 space-y-1 text-sm">
            {TOOLS.map((t) => <li key={t.slug}><Link href={`/${t.slug}`} className="hover:text-gold">{t.title}</Link></li>)}
          </ul>
        </div>
        <div>
          <p className="font-semibold text-white">Site</p>
          <ul className="mt-2 space-y-1 text-sm">
            <li><Link href="/privacy" className="hover:text-gold">Privacy Policy</Link></li>
          </ul>
        </div>
      </div>
      <p className="border-t border-white/15 py-4 text-center text-sm text-white/60">© {new Date().getFullYear()} {SITE.name}</p>
    </footer>
  );
}
