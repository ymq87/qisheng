import { hasTursoConfig, isEphemeralDatabase, isRenderRuntime, storageDriver } from "@/lib/config";
import { ensureDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await ensureDb();
    await db.execute("SELECT 1 AS ok");
    return Response.json(
      {
        ok: true,
        database: isEphemeralDatabase() ? "local-sqlite" : "turso-libsql",
        storage: storageDriver(),
        s3Configured:
          storageDriver() !== "s3" ||
          Boolean(process.env.FILEBASE_BUCKET && process.env.FILEBASE_KEY && process.env.FILEBASE_SECRET),
        warnings: [
          ...(isEphemeralDatabase() && isRenderRuntime()
            ? ["Render 免费实例会丢失本地数据库，请配置 TURSO_DATABASE_URL 与 TURSO_AUTH_TOKEN"]
            : []),
          ...(hasTursoConfig() && !process.env.TURSO_AUTH_TOKEN ? ["远程数据库未配置 TURSO_AUTH_TOKEN"] : []),
        ],
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[health] failed", error);
    return Response.json({ ok: false, error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
