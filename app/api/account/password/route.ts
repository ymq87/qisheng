import { changeOwnPassword, requireUser } from "@/lib/auth";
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

export async function POST(request: Request) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    const { user, sessionId } = await requireUser();
    assertRateLimit(`password:${user.id}`, 5, 10 * 60 * 1000, "密码修改尝试过于频繁，请十分钟后再试");
    const body = asObject(await readJson(request));
    await changeOwnPassword(user.id, sessionId, body);
    return jsonOk({});
  } catch (error) {
    return jsonError(error);
  }
}
