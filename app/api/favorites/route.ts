import { hasAgeConsent, requireUser } from "@/lib/auth";
import { toggleFavorite } from "@/lib/catalog";
import { ApiError, asObject, assertSameOrigin, jsonError, jsonOk, readJson, requireMethod } from "@/lib/http";
import { assertRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    const { user } = await requireUser();
    assertRateLimit(`favorite:${user.id}`, 60, 60 * 1000, "收藏操作太频繁，请稍后再试");
    const body = asObject(await readJson(request));
    const workId = typeof body.workId === "string" ? body.workId.trim() : "";
    if (!/^QS-[A-Za-z0-9-]{4,20}$/.test(workId)) {
      throw new ApiError(400, "VALIDATION_ERROR", "作品编号不正确");
    }
    const result = await toggleFavorite(user.id, workId, await hasAgeConsent());
    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}
