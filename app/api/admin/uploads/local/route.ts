import { getAdminWork, getCatalogStorageBytes } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { AUDIO_TYPES, COVER_TYPES, maxAudioBytes, maxCoverBytes, storageLimitBytes } from "@/lib/config";
import { ApiError, assertSameOrigin, jsonError, jsonOk, requireMethod } from "@/lib/http";
import { assertRateLimit } from "@/lib/rate-limit";
import { putLocalObject } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  try {
    requireMethod(request, "PUT");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-local-upload:${user.id}`, 240, 60 * 60 * 1000, "上传请求太频繁，请稍后再试");
    const url = new URL(request.url);
    const key = url.searchParams.get("key") ?? "";
    const workId = url.searchParams.get("workId") ?? "";
    const match = /^(audio|covers)\/(QS-[A-Z0-9]{6})\/([a-f0-9-]+)\.([a-z0-9]+)$/.exec(key);
    if (!match || match[2] !== workId) throw new ApiError(400, "INVALID_UPLOAD_KEY", "上传路径不合法");
    const kind = match[1] === "covers" ? "cover" : "audio";
    const contentType = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const ext = kind === "cover" ? COVER_TYPES[contentType] : AUDIO_TYPES[contentType];
    if (!ext || ext !== match[4]) throw new ApiError(400, "VALIDATION_ERROR", "文件类型与扩展名不匹配");
    const work = await getAdminWork(workId);
    if (!work) throw new ApiError(404, "WORK_NOT_FOUND", "作品不存在");
    const limit = kind === "cover" ? maxCoverBytes() : maxAudioBytes();
    const declared = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > limit) {
      throw new ApiError(413, "FILE_TOO_LARGE", "上传文件超过大小限制");
    }
    const buffer = Buffer.from(await request.arrayBuffer());
    if (buffer.length === 0) throw new ApiError(400, "EMPTY_UPLOAD", "上传文件为空");
    if (buffer.length > limit) throw new ApiError(413, "FILE_TOO_LARGE", "上传文件超过大小限制");
    const used = await getCatalogStorageBytes();
    if (used + buffer.length > storageLimitBytes()) {
      throw new ApiError(413, "STORAGE_LIMIT", "目录资源将超过免费存储预算，请先删除旧素材");
    }
    await putLocalObject(key, buffer);
    return jsonOk({ key, sizeBytes: buffer.length });
  } catch (error) {
    return jsonError(error);
  }
}
