// 创建管理员，或把已有账号提升为管理员并重置密码（用于本地初始化与忘记密码后的恢复）。
// 用法：npm run admin:create -- admin@example.com "StrongPassword123" "站长"
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const [emailArg, passwordArg, nameArg] = process.argv.slice(2);
const email = (emailArg ?? "").trim().toLowerCase();
const password = passwordArg ?? "";
const displayName = (nameArg ?? "站长").trim().slice(0, 24) || "站长";

if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
  console.error("邮箱格式不正确。用法：npm run admin:create -- admin@example.com \"StrongPassword123\" \"站长\"");
  process.exit(1);
}
if (password.length < 10) {
  console.error("密码至少需要 10 位（建议同时包含大小写字母、数字和符号）。");
  process.exit(1);
}

async function main() {
  const [{ ensureDb }, { hashPassword }] = await Promise.all([
    import("../lib/db"),
    import("../lib/password"),
  ]);

  const db = await ensureDb();
  const now = Date.now();
  const hash = await hashPassword(password);
  const existing = await db.execute({ sql: "SELECT id FROM users WHERE email = ? LIMIT 1", args: [email] });

  if (existing.rows.length > 0) {
    const id = String(existing.rows[0].id);
    await db.execute({
      sql: "UPDATE users SET role = 'admin', status = 'active', password_hash = ?, updated_at = ? WHERE id = ?",
      args: [hash, now, id],
    });
    await db.execute({ sql: "DELETE FROM sessions WHERE user_id = ?", args: [id] });
    console.log(`已更新管理员：${email}（密码已重置，旧登录会话已全部注销）`);
  } else {
    const id = `usr_${crypto.randomUUID().replace(/-/g, "")}`;
    await db.execute({
      sql: `INSERT INTO users(id, email, display_name, password_hash, role, status, created_at, updated_at)
        VALUES(?, ?, ?, ?, 'admin', 'active', ?, ?)`,
      args: [id, email, displayName, hash, now, now],
    });
    console.log(`已创建管理员：${email}（昵称：${displayName}）`);
  }
  process.exit(0);
}

main().catch((error) => {
  console.error("创建管理员失败：", error instanceof Error ? error.message : error);
  process.exit(1);
});
