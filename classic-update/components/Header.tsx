"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SITE, TOOLS } from "@/lib/site";

export default function Header() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b-4 border-gold bg-navy text-white">
      <div className="mx-auto flex max-w-5xl flex-col px-5 md:flex-row md:items-center md:gap-8">
        <Link href="/" className="flex items-center gap-2 py-3 font-serif text-2xl font-bold">
          <svg width="22" height="26" viewBox="0 0 40 48" aria-hidden="true">
            <path d="M4 2h22l10 10v34H4z" fill="#c9a24a" />
            <path d="M26 2v10h10z" fill="#f0dca4" />
          </svg>
          {SITE.name}
        </Link>
        <nav aria-label="Tools" className="-mx-5 flex gap-5 overflow-x-auto whitespace-nowrap px-5 pb-3 text-sm md:mx-0 md:ml-auto md:px-0 md:pb-0">
          {TOOLS.map((t) => {
            const active = path === `/${t.slug}`;
            return (
              <Link
                key={t.slug} href={`/${t.slug}`} aria-current={active ? "page" : undefined}
                className={`border-b-2 py-1 ${active ? "border-gold font-semibold text-gold" : "border-transparent text-white/80 hover:text-gold"}`}
              >
                {t.title}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
