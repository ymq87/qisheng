import { addTrack, reorderTracks } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { ApiError, asObject, assertSameOrigin, jsonError, jsonOk, readJson, requireMethod } from "@/lib/http";
import { assertRateLimit } from "@/lib/rate-limit";
import { isAllowedAudioType } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-track-add:${user.id}`, 120, 60 * 60 * 1000, "音轨登记太频繁，请稍后再试");
    const { id } = await context.params;
    const body = asObject(await readJson(request));
    const key = typeof body.key === "string" ? body.key.trim() : "";
    const contentType = typeof body.contentType === "string" ? body.contentType.trim().toLowerCase() : "";
    const sizeBytes = Number(body.sizeBytes ?? 0);
    if (!/^audio\/QS-[A-Z0-9]{6}\/[a-f0-9-]+\.[a-z0-9]+$/.test(key)) {
      throw new ApiError(400, "INVALID_UPLOAD_KEY", "音频上传路径不正确");
    }
    if (key.split("/")[1] !== id) throw new ApiError(400, "INVALID_UPLOAD_KEY", "音频上传路径与作品不匹配");
    if (!isAllowedAudioType(contentType)) throw new ApiError(400, "VALIDATION_ERROR", "不支持的音频格式");
    const track = await addTrack(id, {
      key,
      title: body.title,
      contentType,
      sizeBytes,
      durationSeconds: body.durationSeconds,
    });
    return jsonOk({ track }, { status: 201 });
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("[track] attach failed", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireMethod(request, "PUT");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-track-order:${user.id}`, 120, 10 * 60 * 1000);
    const { id } = await context.params;
    const body = asObject(await readJson(request));
    await reorderTracks(id, body.trackIds);
    return jsonOk({});
  } catch (error) {
    return jsonError(error);
  }
}
