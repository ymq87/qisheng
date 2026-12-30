import { registerUser } from "@/lib/auth";
import { assertRateLimit } from "@/lib/rate-limit";
import {
  ApiError,
  asObject,
  assertSameOrigin,
  getClientIp,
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
    const ip = getClientIp(request);
    assertRateLimit(`register:ip:${ip}`, 5, 60 * 60 * 1000, "注册请求太频繁，请一小时后再试");
    assertRateLimit(`register:day:${ip}`, 20, 24 * 60 * 60 * 1000, "今日注册请求次数已达上限");
    const body = asObject(await readJson(request));
    const { user } = await registerUser(body, ip, request);
    return jsonOk({ user, redirect: "/" }, { status: 201 });
  } catch (error) {
    return jsonError(error instanceof ApiError ? error : error);
  }
}
