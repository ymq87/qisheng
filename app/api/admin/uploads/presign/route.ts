import { getAdminWork, getCatalogStorageBytes } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { AUDIO_TYPES, COVER_TYPES, storageLimitBytes } from "@/lib/config";
import { ApiError, asObject, assertSameOrigin, jsonError, jsonOk, readJson, requireMethod } from "@/lib/http";
import { assertRateLimit } from "@/lib/rate-limit";
import { createUploadTarget } from "@/lib/storage";
import { parseUploadRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-presign-hour:${user.id}`, 240, 60 * 60 * 1000, "上传请求太频繁，请稍后再试");
    assertRateLimit(`admin-presign-day:${user.id}`, 1000, 24 * 60 * 60 * 1000, "今日上传请求次数已达上限");
    const body = asObject(await readJson(request));
    const { workId, kind, contentType, sizeBytes } = parseUploadRequest(body);
    const work = await getAdminWork(workId);
    if (!work) throw new ApiError(404, "WORK_NOT_FOUND", "作品不存在");
    const used = await getCatalogStorageBytes();
    if (used + sizeBytes > storageLimitBytes()) {
      throw new ApiError(413, "STORAGE_LIMIT", "目录资源将超过免费存储预算，请先删除旧素材");
    }
    const ext = kind === "cover" ? COVER_TYPES[contentType] : AUDIO_TYPES[contentType];
    const key = `${kind === "cover" ? "covers" : "audio"}/${workId}/${crypto.randomUUID()}.${ext}`;
    let target;
    try {
      target = await createUploadTarget({ workId, kind, key, contentType });
    } catch (error) {
      console.error("[presign] storage unavailable", error);
      throw new ApiError(
        503,
        "STORAGE_UNAVAILABLE",
        "外部存储暂时不可用，请检查 Filebase 的 Bucket、Key、Secret 配置以及 CORS 设置",
      );
    }
    return jsonOk({
      key,
      url: target.url,
      headers: target.headers,
      driver: target.driver,
      expiresIn: target.expiresIn,
      contentType,
    });
  } catch (error) {
    return jsonError(error);
  }
}
