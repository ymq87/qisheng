import { ensureDb } from "./db";
import { ApiError } from "./http";

export type AdminUserRow = {
  id: string;
  email: string;
  displayName: string;
  role: "user" | "admin";
  status: "active" | "suspended";
  createdAt: number;
  favoriteCount: number;
  activeSessions: number;
};

function n(value: unknown) {
  return Number(value ?? 0);
}

function s(value: unknown) {
  return String(value ?? "");
}

export async function listAdminUsers(q?: string): Promise<AdminUserRow[]> {
  const db = await ensureDb();
  const query = (q ?? "").trim().slice(0, 80);
  const like = `%${query.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
  const result = await db.execute({
    sql: `SELECT u.id, u.email, u.display_name, u.role, u.status, u.created_at,
      (SELECT COUNT(*) FROM favorites f WHERE f.user_id = u.id) AS favorite_count,
      (SELECT COUNT(*) FROM sessions se WHERE se.user_id = u.id AND se.expires_at > ?) AS active_sessions
      FROM users u
      WHERE (? = '' OR u.email LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\')
      ORDER BY u.created_at DESC LIMIT 200`,
    args: [Date.now(), query, like, like],
  });
  return result.rows.map((row) => ({
    id: s(row.id),
    email: s(row.email),
    displayName: s(row.display_name),
    role: row.role === "admin" ? "admin" : "user",
    status: row.status === "suspended" ? "suspended" : "active",
    createdAt: n(row.created_at),
    favoriteCount: n(row.favorite_count),
    activeSessions: n(row.active_sessions),
  }));
}

export async function updateUserByAdmin(
  adminId: string,
  targetId: string,
  raw: { role?: unknown; status?: unknown },
) {
  const db = await ensureDb();
  if (adminId === targetId) {
    throw new ApiError(400, "SELF_MODIFICATION", "不能在用户管理中修改自己的角色或状态");
  }
  const result = await db.execute({
    sql: "SELECT id, role, status FROM users WHERE id = ? LIMIT 1",
    args: [targetId],
  });
  const target = result.rows[0];
  if (!target) throw new ApiError(404, "USER_NOT_FOUND", "用户不存在");
  const currentRole = target.role === "admin" ? "admin" : "user";
  const currentStatus = target.status === "suspended" ? "suspended" : "active";
  const nextRole = raw.role === undefined ? currentRole : raw.role === "admin" ? "admin" : raw.role === "user" ? "user" : null;
  const nextStatus = raw.status === undefined ? currentStatus : raw.status === "suspended" ? "suspended" : raw.status === "active" ? "active" : null;
  if (!nextRole) throw new ApiError(400, "VALIDATION_ERROR", "角色选项不正确");
  if (!nextStatus) throw new ApiError(400, "VALIDATION_ERROR", "状态选项不正确");
  const wouldRemoveActiveAdmin =
    currentRole === "admin" && currentStatus === "active" && (nextRole !== "admin" || nextStatus !== "active");
  if (wouldRemoveActiveAdmin) {
    const countResult = await db.execute(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND status = 'active'",
    );
    if (n(countResult.rows[0]?.count) <= 1) {
      throw new ApiError(400, "LAST_ADMIN", "至少需要保留一名可用的管理员");
    }
  }
  const now = Date.now();
  const statements: Array<{ sql: string; args: Array<string | number> }> = [
    {
      sql: "UPDATE users SET role = ?, status = ?, updated_at = ? WHERE id = ?",
      args: [nextRole, nextStatus, now, targetId],
    },
  ];
  if (nextStatus === "suspended") {
    statements.push({ sql: "DELETE FROM sessions WHERE user_id = ?", args: [targetId] });
  }
  await db.batch(statements, "write");
  return { id: targetId, role: nextRole, status: nextStatus };
}
