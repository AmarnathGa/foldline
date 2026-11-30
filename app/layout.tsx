import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import Link from "next/link";
import Script from "next/script";

import "./globals.css";
import { SITE, TOOLS } from "@/lib/site";

const font = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
});

export const metadata: Metadata = {
  title: "Foldline PDF",
  description: "PDF tools",
  verification: {
    google: "G91CG2-W1Xg4hRDCGQN9ocyPultpflZDcNR3edDdYY4",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={font.variable}>
      <body className="font-sans antialiased">
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-STTM32DX6T"
          strategy="afterInteractive"
        />

        <Script id="ga-init" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-STTM32DX6T');
          `}
        </Script>

        <header className="border-b border-line bg-white">
          <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
            <Link href="/" className="mr-auto text-xl font-bold">
              {SITE.name}
            </Link>

            {TOOLS.map((tool) => (
              <Link
                key={tool.slug}
                href={`/${tool.slug}`}
                className="text-sm hover:text-accent"
              >
                {tool.title}
              </Link>
            ))}
          </nav>
        </header>

        <main>{children}</main>

        <footer className="mt-24 border-t border-line px-5 py-8 text-center text-sm text-ink/60">
          © {new Date().getFullYear()} {SITE.name}.{" "}
          <Link href="/privacy" className="underline">
            Privacy
          </Link>
        </footer>
      </body>
    </html>
  );
}