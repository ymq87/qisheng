import { requireAdmin } from "@/lib/auth";
import { asObject, assertSameOrigin, jsonError, jsonOk, readJson, requireMethod } from "@/lib/http";
import { assertRateLimit } from "@/lib/rate-limit";
import { updateUserByAdmin } from "@/lib/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireMethod(request, "PATCH");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-users-update:${user.id}`, 60, 10 * 60 * 1000, "用户管理操作太频繁");
    const { id } = await context.params;
    const body = asObject(await readJson(request));
    const result = await updateUserByAdmin(user.id, id, { role: body.role, status: body.status });
    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}
