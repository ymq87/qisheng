import { setAgeConsent } from "@/lib/auth";
import { assertRateLimit } from "@/lib/rate-limit";
import { assertSameOrigin, getClientIp, jsonError, jsonOk, requireMethod } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    assertRateLimit(`age:${getClientIp(request)}`, 30, 10 * 60 * 1000);
    await setAgeConsent();
    return jsonOk({});
  } catch (error) {
    return jsonError(error);
  }
}
