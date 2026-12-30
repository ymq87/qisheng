import { createClient, type Client } from "@libsql/client";
import { promises as fs } from "node:fs";
import path from "node:path";
import { localDbPath } from "./config";
import { DEMO_WORKS } from "./demo-data";
import { hashPassword } from "./password";
import { normalizeEmail } from "./utils";

const globalDb = globalThis as unknown as {
  __qishengDb?: Client;
  __qishengDbReady?: Promise<void>;
  __qishengPendingDir?: string;
};

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS _meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  ip TEXT,
  user_agent TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS works (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  circle TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover_key TEXT,
  cover_type TEXT,
  cover_size_bytes INTEGER NOT NULL DEFAULT 0,
  language TEXT NOT NULL DEFAULT 'zh-CN',
  maturity TEXT NOT NULL DEFAULT 'all' CHECK(maturity IN ('all', 'adult')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'published')),
  is_featured INTEGER NOT NULL DEFAULT 0,
  play_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  published_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_works_status_published ON works(status, published_at);
CREATE INDEX IF NOT EXISTS idx_works_status_plays ON works(status, play_count);

CREATE TABLE IF NOT EXISTS work_tags (
  work_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  PRIMARY KEY (work_id, tag),
  FOREIGN KEY(work_id) REFERENCES works(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_work_tags_tag ON work_tags(tag);

CREATE TABLE IF NOT EXISTS work_performers (
  work_id TEXT NOT NULL,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (work_id, name),
  FOREIGN KEY(work_id) REFERENCES works(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_work_performers_name ON work_performers(name);

CREATE TABLE IF NOT EXISTS tracks (
  id TEXT PRIMARY KEY,
  work_id TEXT NOT NULL,
  title TEXT NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL,
  track_number INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  FOREIGN KEY(work_id) REFERENCES works(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_tracks_work ON tracks(work_id, track_number);

CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL,
  work_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, work_id),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(work_id) REFERENCES works(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_favorites_work ON favorites(work_id);

CREATE TABLE IF NOT EXISTS play_progress (
  user_id TEXT NOT NULL,
  track_id TEXT NOT NULL,
  work_id TEXT NOT NULL,
  position_seconds REAL NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, track_id),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(track_id) REFERENCES tracks(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_progress_user_time ON play_progress(user_id, updated_at);

CREATE TABLE IF NOT EXISTS play_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  track_id TEXT NOT NULL,
  work_id TEXT NOT NULL,
  ticket_hash TEXT NOT NULL UNIQUE,
  reserved_seconds INTEGER NOT NULL,
  reserved_bytes INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  revoked_at INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(track_id) REFERENCES tracks(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_play_sessions_user ON play_sessions(user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_play_sessions_track ON play_sessions(user_id, track_id, expires_at);

CREATE TABLE IF NOT EXISTS daily_usage (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  seconds_reserved INTEGER NOT NULL DEFAULT 0,
  sessions_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS monthly_usage (
  month TEXT PRIMARY KEY,
  bytes_reserved INTEGER NOT NULL DEFAULT 0,
  sessions_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

function makeClient() {
  const configured = process.env.TURSO_DATABASE_URL?.trim();
  if (configured) {
    if (configured.startsWith("turso://")) {
      throw new Error(
        "当前项目使用 libSQL 驱动：请在 Turso 创建默认的 libSQL 数据库，并填写 libsql:// 开头的 TURSO_DATABASE_URL。",
      );
    }
    return createClient({
      url: configured,
      authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
    });
  }
  const dbFile = path.resolve(/* turbopackIgnore: true */ process.cwd(), localDbPath());
  return createClient({ url: `file:${dbFile.replace(/\\/g, "/")}` });
}

export function getDb() {
  if (!globalDb.__qishengDb) {
    if (!process.env.TURSO_DATABASE_URL?.trim()) {
      const dbFile = path.resolve(/* turbopackIgnore: true */ process.cwd(), localDbPath());
      if (!globalDb.__qishengPendingDir) {
        globalDb.__qishengPendingDir = path.dirname(dbFile);
      }
    }
    globalDb.__qishengDb = makeClient();
  }
  return globalDb.__qishengDb;
}

async function seedDemo(db: Client) {
  const seeded = await db.execute({
    sql: "SELECT value FROM _meta WHERE key = ?",
    args: ["demo_seeded"],
  });
  if (seeded.rows.length > 0) return;
  if (process.env.SEED_DEMO === "false") {
    await db.execute({
      sql: "INSERT OR REPLACE INTO _meta(key, value) VALUES(?, ?)",
      args: ["demo_seeded", "skipped"],
    });
    return;
  }
  const now = Date.now();
  const statements: Array<{ sql: string; args: Array<string | number | null> }> = [];
  for (const work of DEMO_WORKS) {
    const publishedAt = now - work.offsetDays * 86_400_000;
    statements.push({
      sql: `INSERT OR IGNORE INTO works
        (id, title, circle, description, cover_key, cover_type, cover_size_bytes, language, maturity, status, is_featured, play_count, created_by, published_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 'published', ?, ?, NULL, ?, ?, ?)`,
      args: [
        work.id,
        work.title,
        work.circle,
        work.description,
        work.coverKey,
        work.coverType,
        work.language,
        work.maturity,
        work.featured ? 1 : 0,
        work.playCount,
        publishedAt,
        publishedAt,
        publishedAt,
      ],
    });
    for (const tag of work.tags) {
      statements.push({
        sql: "INSERT OR IGNORE INTO work_tags(work_id, tag) VALUES(?, ?)",
        args: [work.id, tag],
      });
    }
    work.performers.forEach((name, index) => {
      statements.push({
        sql: "INSERT OR IGNORE INTO work_performers(work_id, name, position) VALUES(?, ?, ?)",
        args: [work.id, name, index],
      });
    });
    for (const track of work.tracks) {
      statements.push({
        sql: `INSERT OR IGNORE INTO tracks
          (id, work_id, title, storage_key, content_type, size_bytes, duration_seconds, track_number, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          `trk_${work.id.toLowerCase()}_${track.trackNumber}`,
          work.id,
          track.title,
          track.storageKey,
          track.contentType,
          track.sizeBytes,
          track.durationSeconds,
          track.trackNumber,
          publishedAt,
        ],
      });
    }
  }
  statements.push({
    sql: "INSERT OR REPLACE INTO _meta(key, value) VALUES(?, ?)",
    args: ["demo_seeded", String(now)],
  });
  await db.batch(statements, "write");
}

async function bootstrapAdmin(db: Client) {
  const adminCount = await db.execute("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'");
  if (Number(adminCount.rows[0]?.count ?? 0) > 0) return;
  const email = normalizeEmail(process.env.BOOTSTRAP_ADMIN_EMAIL ?? "");
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? "";
  const displayName = (process.env.BOOTSTRAP_ADMIN_NAME || "站长").trim().slice(0, 24) || "站长";
  if (!email || !password) {
    console.info("[qisheng] 尚未创建管理员：首次部署可设置 BOOTSTRAP_ADMIN_EMAIL 与 BOOTSTRAP_ADMIN_PASSWORD。");
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || password.length < 10) {
    console.error("[qisheng] 管理员初始化失败：邮箱格式不正确或密码少于 10 位。");
    return;
  }
  const now = Date.now();
  const passwordHash = await hashPassword(password);
  const existing = await db.execute({ sql: "SELECT id, role FROM users WHERE email = ?", args: [email] });
  if (existing.rows.length > 0) {
    await db.execute({
      sql: "UPDATE users SET role = 'admin', status = 'active', password_hash = ?, updated_at = ? WHERE id = ?",
      args: [passwordHash, now, String(existing.rows[0].id)],
    });
  } else {
    await db.execute({
      sql: `INSERT INTO users(id, email, display_name, password_hash, role, status, created_at, updated_at)
        VALUES(?, ?, ?, ?, 'admin', 'active', ?, ?)`,
      args: [`usr_${crypto.randomUUID().replace(/-/g, "")}`, email, displayName, passwordHash, now, now],
    });
  }
  console.info(`[qisheng] 已初始化管理员账号：${email}`);
}

async function initialize() {
  if (!process.env.TURSO_DATABASE_URL?.trim()) {
    const dir = globalDb.__qishengPendingDir || path.dirname(path.resolve(/* turbopackIgnore: true */ process.cwd(), localDbPath()));
    await fs.mkdir(dir, { recursive: true });
  }
  const db = getDb();
  if (!process.env.TURSO_DATABASE_URL?.trim()) {
    try {
      await db.execute("PRAGMA foreign_keys = ON");
      await db.execute("PRAGMA busy_timeout = 5000");
      await db.execute("PRAGMA journal_mode = WAL");
    } catch {
      // 远程 libSQL 与部分本地驱动可能忽略这些 PRAGMA。
    }
  }
  await db.executeMultiple(SCHEMA_SQL);
  await seedDemo(db);
  await bootstrapAdmin(db);
}

export async function ensureDb() {
  if (!globalDb.__qishengDbReady) {
    globalDb.__qishengDbReady = initialize().catch((error) => {
      globalDb.__qishengDbReady = undefined;
      throw error;
    });
  }
  await globalDb.__qishengDbReady;
  return getDb();
}

export async function resetDbForTests() {
  if (globalDb.__qishengDb) {
    try {
      globalDb.__qishengDb.close();
    } catch {
      // ignore
    }
  }
  globalDb.__qishengDb = undefined;
  globalDb.__qishengDbReady = undefined;
  globalDb.__qishengPendingDir = undefined;
}
