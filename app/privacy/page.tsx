import type { Metadata } from "next";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12 leading-relaxed">
      <h1 className="text-4xl font-bold">Privacy Policy</h1>
      <p className="mt-6">
        {SITE.name} processes your files in your browser. Your PDFs and images are not uploaded to our servers.
      </p>
      <p className="mt-4">
        We may use analytics or advertising services that collect usage data such as pages visited and device type.
        Update this page to list the exact services you use and a contact email before you launch.
      </p>
      <p className="mt-4">Contact: your-email@your-domain.com</p>
    </div>
  );
}
