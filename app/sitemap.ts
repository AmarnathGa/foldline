import { SITE, TOOLS } from "@/lib/site";
export default function sitemap() {
  return ["", ...TOOLS.map((t) => t.slug), "privacy"].map((p) => ({ url: `${SITE.url}/${p}` }));
}
