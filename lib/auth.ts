import { cookies } from "next/headers";
import {
  AGE_COOKIE,
  MAX_ACTIVE_SESSIONS_PER_USER,
  SESSION_COOKIE,
  SESSION_DAYS,
} from "./config";
import { ensureDb } from "./db";
import { ApiError } from "./http";
import { hashPassword, randomToken, sha256, verifyPassword } from "./password";
import { getSettings } from "./settings";
import { normalizeEmail } from "./utils";
import {
  parseDisplayName,
  parseLoginInput,
  parseRegisterInput,
  validatePassword,
  type RegisterInput,
} from "./validation";

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  role: "user" | "admin";
  createdAt: number;
};

export type AuthContext = {
  user: AuthUser;
  sessionId: string;
};

type UserRow = {
  id: string;
  email: string;
  display_name: string;
  role: string;
  status: string;
  created_at: number | bigint;
};

function toAuthUser(row: UserRow): AuthUser {
  return {
    id: String(row.id),
    email: String(row.email),
    displayName: String(row.display_name),
    role: row.role === "admin" ? "admin" : "user",
    createdAt: Number(row.created_at),
  };
}

function userAgentOf(request?: Request) {
  return (request?.headers.get("user-agent") ?? "").slice(0, 400);
}

export async function createSession(userId: string, ip = "local", request?: Request) {
  const db = await ensureDb();
  const now = Date.now();
  const expiresAt = now + SESSION_DAYS * 86_400_000;
  const sessionId = `ses_${crypto.randomUUID().replace(/-/g, "")}`;
  const token = randomToken(32);
  await db.execute({
    sql: "DELETE FROM sessions WHERE expires_at <= ?",
    args: [now],
  });
  await db.execute({
    sql: `INSERT INTO sessions(id, user_id, token_hash, expires_at, created_at, ip, user_agent)
      VALUES(?, ?, ?, ?, ?, ?, ?)`,
    args: [sessionId, userId, sha256(token), expiresAt, now, ip.slice(0, 80), userAgentOf(request)],
  });
  const sessions = await db.execute({
    sql: "SELECT id FROM sessions WHERE user_id = ? ORDER BY created_at DESC",
    args: [userId],
  });
  const stale = sessions.rows.slice(MAX_ACTIVE_SESSIONS_PER_USER).map((row) => String(row.id));
  for (const staleId of stale) {
    await db.execute({ sql: "DELETE FROM sessions WHERE id = ? AND user_id = ?", args: [staleId, userId] });
  }
  return { sessionId, token, expiresAt };
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await ensureDb();
  const result = await db.execute({
    sql: `SELECT u.id, u.email, u.display_name, u.role, u.status, u.created_at, s.id AS session_id, s.expires_at
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? LIMIT 1`,
    args: [sha256(token)],
  });
  const row = result.rows[0];
  if (!row) return null;
  if (Number(row.expires_at) <= Date.now() || String(row.status) !== "active") return null;
  return { user: toAuthUser(row as unknown as UserRow), sessionId: String(row.session_id) };
}

export async function getCurrentUser() {
  return (await getAuthContext())?.user ?? null;
}

export async function requireUser() {
  const context = await getAuthContext();
  if (!context) {
    throw new ApiError(401, "UNAUTHENTICATED", "请先登录后再继续");
  }
  return context;
}

export async function requireAdmin() {
  const context = await requireUser();
  if (context.user.role !== "admin") {
    throw new ApiError(403, "FORBIDDEN", "无权限执行此操作");
  }
  return context;
}

export async function setSessionCookie(token: string, expiresAt: number) {
  const store = await cookies();
  const secure =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === "true"
      : process.env.NODE_ENV === "production";
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function hasAgeConsent() {
  const store = await cookies();
  return store.get(AGE_COOKIE)?.value === "1";
}

export async function setAgeConsent() {
  const store = await cookies();
  store.set(AGE_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure:
      process.env.COOKIE_SECURE !== undefined
        ? process.env.COOKIE_SECURE === "true"
        : process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 180 * 86_400,
  });
}

export async function registerUser(raw: unknown, ip: string, request?: Request) {
  const db = await ensureDb();
  const settings = await getSettings();
  if (!settings.registrationEnabled) {
    throw new ApiError(403, "REGISTRATION_CLOSED", "站点暂时关闭了新用户注册");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ApiError(400, "VALIDATION_ERROR", "提交的数据格式不正确");
  }
  const input: RegisterInput = parseRegisterInput(raw as Record<string, unknown>);
  const existing = await db.execute({ sql: "SELECT id FROM users WHERE email = ?", args: [input.email] });
  if (existing.rows.length > 0) {
    throw new ApiError(409, "EMAIL_TAKEN", "该邮箱已经注册，请直接登录");
  }
  const now = Date.now();
  const userId = `usr_${crypto.randomUUID().replace(/-/g, "")}`;
  const passwordHash = await hashPassword(input.password);
  try {
    await db.execute({
      sql: `INSERT INTO users(id, email, display_name, password_hash, role, status, created_at, updated_at)
        VALUES(?, ?, ?, ?, 'user', 'active', ?, ?)`,
      args: [userId, input.email, input.displayName, passwordHash, now, now],
    });
  } catch (error) {
    const message = String((error as Error)?.message ?? "");
    if (/UNIQUE|constraint/i.test(message)) {
      throw new ApiError(409, "EMAIL_TAKEN", "该邮箱已经注册，请直接登录");
    }
    throw error;
  }
  const session = await createSession(userId, ip, request);
  await setSessionCookie(session.token, session.expiresAt);
  const user: AuthUser = {
    id: userId,
    email: input.email,
    displayName: input.displayName,
    role: "user",
    createdAt: now,
  };
  return { user };
}

export async function loginUser(raw: unknown, ip: string, request?: Request) {
  const db = await ensureDb();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ApiError(400, "VALIDATION_ERROR", "提交的数据格式不正确");
  }
  const { email, password } = parseLoginInput(raw as Record<string, unknown>);
  const result = await db.execute({
    sql: "SELECT id, email, display_name, password_hash, role, status, created_at FROM users WHERE email = ? LIMIT 1",
    args: [email],
  });
  const row = result.rows[0];
  if (!row) {
    // 让不存在的邮箱也执行一次同级别哈希，减少账号枚举的时序差异。
    await hashPassword(password);
    throw new ApiError(401, "INVALID_CREDENTIALS", "邮箱或密码不正确");
  }
  const valid = await verifyPassword(password, String(row.password_hash));
  if (!valid) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "邮箱或密码不正确");
  }
  if (String(row.status) !== "active") {
    throw new ApiError(403, "ACCOUNT_SUSPENDED", "该账号已被暂停，请联系管理员");
  }
  const session = await createSession(String(row.id), ip, request);
  await setSessionCookie(session.token, session.expiresAt);
  return { user: toAuthUser(row as unknown as UserRow) };
}

export async function logoutCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await ensureDb();
    await db.execute({ sql: "DELETE FROM sessions WHERE token_hash = ?", args: [sha256(token)] });
  }
  await clearSessionCookie();
}

export async function updateOwnProfile(userId: string, raw: unknown) {
  const db = await ensureDb();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ApiError(400, "VALIDATION_ERROR", "提交的数据格式不正确");
  }
  const displayName = parseDisplayName((raw as Record<string, unknown>).displayName);
  await db.execute({
    sql: "UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?",
    args: [displayName, Date.now(), userId],
  });
  return { displayName };
}

export async function changeOwnPassword(
  userId: string,
  currentSessionId: string,
  raw: unknown,
) {
  const db = await ensureDb();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ApiError(400, "VALIDATION_ERROR", "提交的数据格式不正确");
  }
  const body = raw as Record<string, unknown>;
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (!currentPassword) throw new ApiError(400, "VALIDATION_ERROR", "请输入当前密码");
  validatePassword(newPassword);
  if (newPassword !== body.confirmPassword) {
    throw new ApiError(400, "VALIDATION_ERROR", "两次输入的新密码不一致");
  }
  if (currentPassword === newPassword) {
    throw new ApiError(400, "VALIDATION_ERROR", "新密码不能与当前密码相同");
  }
  const result = await db.execute({ sql: "SELECT password_hash FROM users WHERE id = ?", args: [userId] });
  const row = result.rows[0];
  if (!row || !(await verifyPassword(currentPassword, String(row.password_hash)))) {
    throw new ApiError(400, "WRONG_PASSWORD", "当前密码不正确");
  }
  const hash = await hashPassword(newPassword);
  const now = Date.now();
  await db.batch(
    [
      {
        sql: "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
        args: [hash, now, userId],
      },
      {
        sql: "DELETE FROM sessions WHERE user_id = ? AND id <> ?",
        args: [userId, currentSessionId],
      },
    ],
    "write",
  );
}

export async function createSessionForTests(userId: string) {
  return createSession(userId, "127.0.0.1");
}
