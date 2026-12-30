import type { MetadataRoute } from "next";
import { listPublicWorks } from "@/lib/catalog";
import { siteUrl } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const entries: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: "daily", priority: 1 },
    { url: `${base}/works`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/discover`, changeFrequency: "weekly", priority: 0.7 },
  ];
  try {
    const works = await listPublicWorks({ pageSize: 24, includeAdult: false, sort: "latest" });
    for (const work of works.items) {
      entries.push({
        url: `${base}/works/${work.id}`,
        lastModified: new Date(work.updatedAt),
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  } catch (error) {
    console.error("[sitemap] 读取作品失败", error);
  }
  return entries;
}
