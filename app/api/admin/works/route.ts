import { createDraftWork, listAdminWorks } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import {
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

export async function GET(request: Request) {
  try {
    requireMethod(request, "GET");
    await requireAdmin();
    return jsonOk({ works: await listAdminWorks() });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireMethod(request, "POST");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-create-work:${user.id}`, 30, 60 * 60 * 1000, "新建作品太频繁，请稍后再试");
    const body = asObject(await readJson(request));
    const input = parseWorkInput(body);
    const id = await createDraftWork(input, user.id);
    return jsonOk({ id, status: "draft" }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
