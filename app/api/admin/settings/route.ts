import { requireAdmin } from "@/lib/auth";
import { asObject, assertSameOrigin, jsonError, jsonOk, readJson, requireMethod } from "@/lib/http";
import { assertRateLimit } from "@/lib/rate-limit";
import { saveSettings } from "@/lib/settings";
import { parseSettingsInput } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    requireMethod(request, "PATCH");
    assertSameOrigin(request);
    const { user } = await requireAdmin();
    assertRateLimit(`admin-settings:${user.id}`, 30, 10 * 60 * 1000, "设置保存太频繁");
    const body = asObject(await readJson(request));
    const settings = parseSettingsInput(body);
    await saveSettings(settings);
    return jsonOk({ settings });
  } catch (error) {
    return jsonError(error);
  }
}
