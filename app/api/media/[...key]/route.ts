import { promises as fs } from "node:fs";
import { localObjectPath } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string[] }> },
) {
  const { key: segments } = await context.params;
  const key = segments.join("/");
  if (!/^covers\/QS-[A-Z0-9]{6}\/[a-f0-9-]+\.(jpg|jpeg|png|webp)$/.test(key)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const target = localObjectPath(key);
    const data = await fs.readFile(target);
    const ext = key.split(".").pop() ?? "";
    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
