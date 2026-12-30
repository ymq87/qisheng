import { logoutCurrentSession } from "@/lib/auth";
import { assertSameOrigin, jsonError, jsonOk, requireMethod } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    await logoutCurrentSession();
    return jsonOk({});
  } catch (error) {
    return jsonError(error);
  }
}
