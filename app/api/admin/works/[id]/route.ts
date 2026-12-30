import { deleteWork, getAdminWork, updateWorkMetadata } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import {
  ApiError,
  asObject,
  assertSameOrigin,
  jsonError,
  jsonOk,
  readJson,
  requireMethod,
} from "@/lib/http";
import { assertRateLimit } from "@/lib/rate-limit";
import { parseWorkInput } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  try {
    requireMethod(request, "GET");
    await requireAdmin();
    const { id } = await context.params;
    const work = await getAdminWork(id);
    if (!work) throw new ApiError(404, "WORK_NOT_FOUND", "作品不存在");
    return jsonOk({ work });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    requireMethod(request, "PATCH");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-update-work:${user.id}`, 120, 10 * 60 * 1000, "保存操作太频繁，请稍后再试");
    const { id } = await context.params;
    const body = asObject(await readJson(request));
    const input = parseWorkInput(body);
    let status: "draft" | "published" | undefined;
    if (body.status !== undefined) {
      if (body.status !== "draft" && body.status !== "published") {
        throw new ApiError(400, "VALIDATION_ERROR", "作品状态不正确");
      }
      status = body.status;
    }
    await updateWorkMetadata(id, input, status);
    return jsonOk({ id, status });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    requireMethod(request, "DELETE");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-delete-work:${user.id}`, 60, 60 * 60 * 1000, "删除操作太频繁，请稍后再试");
    const { id } = await context.params;
    await deleteWork(id);
    return jsonOk({ id });
  } catch (error) {
    return jsonError(error);
  }
}
