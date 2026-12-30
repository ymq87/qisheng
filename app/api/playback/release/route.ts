import { requireUser } from "@/lib/auth";
import { ApiError, asObject, assertSameOrigin, jsonError, jsonOk, readJson, requireMethod } from "@/lib/http";
import { releasePlayback } from "@/lib/playback";
import { assertRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    const { user } = await requireUser();
    assertRateLimit(`playback-release:${user.id}`, 180, 60 * 1000);
    const body = asObject(await readJson(request));
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) throw new ApiError(400, "VALIDATION_ERROR", "缺少播放会话编号");
    await releasePlayback(user.id, sessionId);
    return jsonOk({});
  } catch (error) {
    return jsonError(error);
  }
}
