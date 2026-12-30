import { loginUser } from "@/lib/auth";
import { assertRateLimit, resetRateLimit } from "@/lib/rate-limit";
import {
  asObject,
  assertSameOrigin,
  getClientIp,
  jsonError,
  jsonOk,
  readJson,
  requireMethod,
} from "@/lib/http";
import { normalizeEmail } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    const ip = getClientIp(request);
    const body = asObject(await readJson(request));
    const email = normalizeEmail(typeof body.email === "string" ? body.email : "").slice(0, 254);
    assertRateLimit(`login:ip:${ip}`, 20, 10 * 60 * 1000, "登录尝试过于频繁，请稍后再试");
    assertRateLimit(`login:email:${email || "empty"}`, 8, 10 * 60 * 1000, "该邮箱尝试登录过于频繁，请稍后再试");
    const { user } = await loginUser(body, ip, request);
    resetRateLimit(`login:email:${email}`);
    return jsonOk({
      user,
      redirect: user.role === "admin" ? "/admin" : "/",
    });
  } catch (error) {
    return jsonError(error);
  }
}
