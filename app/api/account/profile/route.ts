import { requireUser, updateOwnProfile } from "@/lib/auth";
import { assertRateLimit } from "@/lib/rate-limit";
import {
  asObject,
  assertSameOrigin,
  jsonError,
  jsonOk,
  readJson,
  requireMethod,
} from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    requireMethod(request, "PATCH");
    assertSameOrigin(request);
    const { user } = await requireUser();
    assertRateLimit(`profile:${user.id}`, 20, 10 * 60 * 1000, "资料修改过于频繁，请稍后再试");
    const body = asObject(await readJson(request));
    const result = await updateOwnProfile(user.id, body);
    return jsonOk({ displayName: result.displayName });
  } catch (error) {
    return jsonError(error);
  }
}
