import { hasAgeConsent, requireUser } from "@/lib/auth";
import { ApiError, asObject, assertSameOrigin, getClientIp, jsonError, jsonOk, readJson, requireMethod } from "@/lib/http";
import { startPlayback } from "@/lib/playback";
import { assertRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    const { user } = await requireUser();
    const ip = getClientIp(request);
    assertRateLimit(`playback:user:${user.id}`, 40, 60 * 1000, "开始播放太频繁，请稍后再试");
    assertRateLimit(`playback:ip:${ip}`, 120, 60 * 1000, "播放请求太频繁，请稍后再试");
    const body = asObject(await readJson(request));
    const trackId = typeof body.trackId === "string" ? body.trackId.trim() : "";
    if (!trackId || trackId.length > 80) throw new ApiError(400, "VALIDATION_ERROR", "音轨编号不正确");
    const result = await startPlayback(user.id, trackId, { allowAdult: await hasAgeConsent() });
    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}
