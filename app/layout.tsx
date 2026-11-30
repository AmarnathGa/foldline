import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { SITE, TOOLS } from "@/lib/site";

const font = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name}: ${SITE.tagline}`, template: `%s | ${SITE.name}` },
  description: "Merge, split and edit PDFs online. Free, and your files never leave your device.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body className="font-sans antialiased">
        <header className="border-b border-line bg-white">
          <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
            <Link href="/" className="mr-auto text-xl font-bold">{SITE.name}</Link>
            {TOOLS.map((t) => (
              <Link key={t.slug} href={`/${t.slug}`} className="text-sm hover:text-accent">{t.title}</Link>
            ))}
          </nav>
        </header>
        <main>{children}</main>
        <footer className="mt-24 border-t border-line px-5 py-8 text-center text-sm text-ink/60">
          © {new Date().getFullYear()} {SITE.name}. <Link href="/privacy" className="underline">Privacy</Link>
        </footer>
      </body>
    </html>
  );
}
