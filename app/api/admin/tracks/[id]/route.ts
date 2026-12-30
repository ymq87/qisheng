import { deleteTrack, updateTrack } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { ApiError, asObject, assertSameOrigin, jsonError, jsonOk, readJson, requireMethod } from "@/lib/http";
import { assertRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    requireMethod(request, "PATCH");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-track-update:${user.id}`, 180, 10 * 60 * 1000);
    const { id } = await context.params;
    const body = asObject(await readJson(request));
    await updateTrack(id, body);
    return jsonOk({ id });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    requireMethod(request, "DELETE");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-track-delete:${user.id}`, 180, 60 * 60 * 1000, "删除操作太频繁，请稍后再试");
    const { id } = await context.params;
    const result = await deleteTrack(id);
    return jsonOk(result);
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("[track] delete failed", error);
    return jsonError(error);
  }
}
