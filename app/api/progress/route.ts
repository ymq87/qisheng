import { requireUser } from "@/lib/auth";
import { ApiError, asObject, assertSameOrigin, jsonError, jsonOk, readJson, requireMethod } from "@/lib/http";
import { assertRateLimit } from "@/lib/rate-limit";
import { savePlaybackProgress } from "@/lib/playback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    const { user } = await requireUser();
    assertRateLimit(`progress:${user.id}`, 240, 60 * 1000, "进度同步过于频繁");
    const body = asObject(await readJson(request));
    const trackId = typeof body.trackId === "string" ? body.trackId.trim() : "";
    const positionSeconds = Number(body.positionSeconds);
    if (!trackId || trackId.length > 80) throw new ApiError(400, "VALIDATION_ERROR", "音轨编号不正确");
    if (!Number.isFinite(positionSeconds) || positionSeconds < 0 || positionSeconds > 12 * 3600) {
      throw new ApiError(400, "VALIDATION_ERROR", "播放位置不正确");
    }
    const result = await savePlaybackProgress(user.id, trackId, positionSeconds);
    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}
