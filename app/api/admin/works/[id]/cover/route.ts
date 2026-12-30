import { attachCover } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { ApiError, asObject, assertSameOrigin, jsonError, jsonOk, readJson, requireMethod } from "@/lib/http";
import { assertRateLimit } from "@/lib/rate-limit";
import { isAllowedCoverType } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-cover:${user.id}`, 60, 60 * 60 * 1000, "封面上传太频繁，请稍后再试");
    const { id } = await context.params;
    const body = asObject(await readJson(request));
    const key = typeof body.key === "string" ? body.key.trim() : "";
    const contentType = typeof body.contentType === "string" ? body.contentType.trim().toLowerCase() : "";
    const sizeBytes = Number(body.sizeBytes ?? 0);
    if (!/^covers\/QS-[A-Z0-9]{6}\/[a-f0-9-]+\.(jpg|jpeg|png|webp)$/.test(key)) {
      throw new ApiError(400, "INVALID_UPLOAD_KEY", "封面上传路径不正确");
    }
    if (key.split("/")[1] !== id) throw new ApiError(400, "INVALID_UPLOAD_KEY", "封面上传路径与作品不匹配");
    if (!isAllowedCoverType(contentType)) throw new ApiError(400, "VALIDATION_ERROR", "不支持的封面格式");
    const result = await attachCover(id, { key, contentType, sizeBytes });
    return jsonOk(result);
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("[cover] attach failed", error);
    return jsonError(error);
  }
}
