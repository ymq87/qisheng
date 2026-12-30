import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { storageDriver } from "@/lib/config";
import { getLocalStreamTicket } from "@/lib/playback";
import { localObjectPath } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(status: number, message: string) {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function handle(request: Request) {
  const ticket = new URL(request.url).searchParams.get("ticket") ?? "";
  const info = await getLocalStreamTicket(ticket);
  if (!info) return errorResponse(404, "播放凭证无效或已过期，请重新点击播放。");

  let filePath: string;
  if (info.storageKey.startsWith("demo/")) {
    filePath = path.join(process.cwd(), "public", info.storageKey);
  } else if (storageDriver() === "local") {
    filePath = localObjectPath(info.storageKey);
  } else {
    return errorResponse(404, "播放来源不可用");
  }
  const stat = await fs.stat(/* turbopackIgnore: true */ filePath).catch(() => null);
  if (!stat || !stat.isFile()) return errorResponse(404, "音频文件不存在");
  const size = stat.size;
  const rangeHeader = request.headers.get("range");
  let start = 0;
  let end = size - 1;
  let status = 200;

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match || (match[1] === "" && match[2] === "")) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" },
      });
    }
    if (match[1] === "") {
      const suffix = Number(match[2]);
      if (!Number.isFinite(suffix) || suffix <= 0) {
        return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
      }
      start = Math.max(0, size - suffix);
      end = size - 1;
    } else {
      start = Number(match[1]);
      end = match[2] === "" ? size - 1 : Number(match[2]);
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size || end < start) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" },
      });
    }
    end = Math.min(end, size - 1);
    status = 206;
  }

  const headers = new Headers({
    "Content-Type": info.contentType || "application/octet-stream",
    "Content-Length": String(end - start + 1),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "Content-Disposition": "inline",
    "X-Content-Type-Options": "nosniff",
  });
  if (status === 206) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  if (request.method === "HEAD") return new Response(null, { status, headers });

  const stream = createReadStream(/* turbopackIgnore: true */ filePath, { start, end });
  return new Response(Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>, {
    status,
    headers,
  });
}

export async function GET(request: Request) {
  try {
    return await handle(request);
  } catch (error) {
    console.error("[stream] error", error);
    return errorResponse(500, "音频读取失败，请稍后重试。");
  }
}

export async function HEAD(request: Request) {
  try {
    return await handle(request);
  } catch {
    return errorResponse(500, "音频读取失败");
  }
}
