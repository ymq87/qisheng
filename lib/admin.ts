import { storageLimitBytes } from "./config";
import { ensureDb } from "./db";
import { ApiError } from "./http";
import { randomCode } from "./password";
import { createAssetUrl, deleteStorageObject, headStorageObject } from "./storage";
import { dayKey, monthKey } from "./utils";
import {
  isAllowedAudioType,
  parseDurationSeconds,
  parseTrackTitle,
  type WorkInput,
} from "./validation";

export type AdminTrack = {
  id: string;
  title: string;
  storageKey: string;
  contentType: string;
  sizeBytes: number;
  durationSeconds: number;
  trackNumber: number;
  createdAt: number;
  isDemo: boolean;
};

export type AdminWork = {
  id: string;
  title: string;
  circle: string;
  description: string;
  coverKey: string | null;
  coverType: string | null;
  coverSizeBytes: number;
  coverUrl: string | null;
  language: string;
  maturity: "all" | "adult";
  status: "draft" | "published";
  isFeatured: boolean;
  playCount: number;
  publishedAt: number | null;
  createdAt: number;
  updatedAt: number;
  tags: string[];
  performers: string[];
  tracks: AdminTrack[];
};

export type AdminWorkListItem = {
  id: string;
  title: string;
  circle: string;
  coverUrl: string | null;
  status: "draft" | "published";
  isFeatured: boolean;
  maturity: "all" | "adult";
  trackCount: number;
  totalDuration: number;
  playCount: number;
  favoriteCount: number;
  updatedAt: number;
};

function n(value: unknown) {
  return Number(value ?? 0);
}

function s(value: unknown) {
  return String(value ?? "");
}

async function catalogStorageBytes(db: Awaited<ReturnType<typeof ensureDb>>) {
  const result = await db.execute(`SELECT
    (SELECT COALESCE(SUM(size_bytes), 0) FROM tracks WHERE storage_key NOT LIKE 'demo/%') +
    (SELECT COALESCE(SUM(cover_size_bytes), 0) FROM works WHERE cover_key IS NOT NULL AND cover_key NOT LIKE 'demo/%') AS total`);
  return n(result.rows[0]?.total);
}

export async function getCatalogStorageBytes() {
  const db = await ensureDb();
  return catalogStorageBytes(db);
}

export async function generateWorkId() {
  const db = await ensureDb();
  for (let i = 0; i < 12; i += 1) {
    const id = `QS-${randomCode(6)}`;
    const existing = await db.execute({ sql: "SELECT 1 FROM works WHERE id = ? LIMIT 1", args: [id] });
    if (existing.rows.length === 0) return id;
  }
  throw new ApiError(500, "ID_GENERATION_FAILED", "无法生成作品编号，请重试");
}

export async function createDraftWork(input: WorkInput, adminId: string) {
  const db = await ensureDb();
  const id = await generateWorkId();
  const now = Date.now();
  const statements: Array<{ sql: string; args: Array<string | number | null> }> = [
    {
      sql: `INSERT INTO works(id, title, circle, description, language, maturity, status, is_featured, created_by, created_at, updated_at)
        VALUES(?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)`,
      args: [
        id,
        input.title,
        input.circle,
        input.description,
        input.language,
        input.maturity,
        input.isFeatured ? 1 : 0,
        adminId,
        now,
        now,
      ],
    },
  ];
  for (const tag of input.tags) {
    statements.push({ sql: "INSERT INTO work_tags(work_id, tag) VALUES(?, ?)", args: [id, tag] });
  }
  input.performers.forEach((name, index) => {
    statements.push({
      sql: "INSERT INTO work_performers(work_id, name, position) VALUES(?, ?, ?)",
      args: [id, name, index],
    });
  });
  await db.batch(statements, "write");
  return id;
}

export async function getAdminWork(workId: string): Promise<AdminWork | null> {
  const db = await ensureDb();
  const result = await db.execute({ sql: "SELECT * FROM works WHERE id = ? LIMIT 1", args: [workId] });
  const row = result.rows[0];
  if (!row) return null;
  const [tagsResult, performersResult, tracksResult] = await Promise.all([
    db.execute({ sql: "SELECT tag FROM work_tags WHERE work_id = ? ORDER BY tag", args: [workId] }),
    db.execute({ sql: "SELECT name FROM work_performers WHERE work_id = ? ORDER BY position, name", args: [workId] }),
    db.execute({ sql: "SELECT * FROM tracks WHERE work_id = ? ORDER BY track_number, created_at", args: [workId] }),
  ]);
  return {
    id: s(row.id),
    title: s(row.title),
    circle: s(row.circle),
    description: s(row.description),
    coverKey: row.cover_key ? s(row.cover_key) : null,
    coverType: row.cover_type ? s(row.cover_type) : null,
    coverSizeBytes: n(row.cover_size_bytes),
    coverUrl: await createAssetUrl(row.cover_key ? s(row.cover_key) : null),
    language: s(row.language),
    maturity: row.maturity === "adult" ? "adult" : "all",
    status: row.status === "published" ? "published" : "draft",
    isFeatured: Boolean(n(row.is_featured)),
    playCount: n(row.play_count),
    publishedAt: row.published_at === null || row.published_at === undefined ? null : n(row.published_at),
    createdAt: n(row.created_at),
    updatedAt: n(row.updated_at),
    tags: tagsResult.rows.map((item) => s(item.tag)),
    performers: performersResult.rows.map((item) => s(item.name)),
    tracks: tracksResult.rows.map((track) => ({
      id: s(track.id),
      title: s(track.title),
      storageKey: s(track.storage_key),
      contentType: s(track.content_type),
      sizeBytes: n(track.size_bytes),
      durationSeconds: n(track.duration_seconds),
      trackNumber: n(track.track_number),
      createdAt: n(track.created_at),
      isDemo: s(track.storage_key).startsWith("demo/"),
    })),
  };
}

export async function listAdminWorks(): Promise<AdminWorkListItem[]> {
  const db = await ensureDb();
  const result = await db.execute(`SELECT w.id, w.title, w.circle, w.cover_key, w.status, w.is_featured, w.maturity, w.play_count, w.updated_at,
    (SELECT COUNT(*) FROM tracks t WHERE t.work_id = w.id) AS track_count,
    (SELECT COALESCE(SUM(t.duration_seconds), 0) FROM tracks t WHERE t.work_id = w.id) AS total_duration,
    (SELECT COUNT(*) FROM favorites f WHERE f.work_id = w.id) AS favorite_count
    FROM works w ORDER BY w.updated_at DESC, w.id DESC`);
  return Promise.all(
    result.rows.map(async (row) => ({
      id: s(row.id),
      title: s(row.title),
      circle: s(row.circle),
      coverUrl: await createAssetUrl(row.cover_key ? s(row.cover_key) : null),
      status: row.status === "published" ? "published" : "draft",
      isFeatured: Boolean(n(row.is_featured)),
      maturity: row.maturity === "adult" ? "adult" : "all",
      trackCount: n(row.track_count),
      totalDuration: n(row.total_duration),
      playCount: n(row.play_count),
      favoriteCount: n(row.favorite_count),
      updatedAt: n(row.updated_at),
    })),
  );
}

async function assertWorkExists(workId: string) {
  const db = await ensureDb();
  const result = await db.execute({
    sql: "SELECT w.id, w.cover_key, (SELECT COUNT(*) FROM tracks t WHERE t.work_id = w.id) AS track_count FROM works w WHERE w.id = ? LIMIT 1",
    args: [workId],
  });
  const row = result.rows[0];
  if (!row) throw new ApiError(404, "WORK_NOT_FOUND", "作品不存在");
  return { id: s(row.id), coverKey: row.cover_key ? s(row.cover_key) : null, trackCount: n(row.track_count) };
}

export async function updateWorkMetadata(
  workId: string,
  input: WorkInput,
  requestedStatus?: "draft" | "published",
) {
  const db = await ensureDb();
  const current = await assertWorkExists(workId);
  if (requestedStatus === "published") {
    if (!current.coverKey) {
      throw new ApiError(400, "PUBLISH_CHECK", "发布前请先上传作品封面");
    }
    if (current.trackCount < 1) {
      throw new ApiError(400, "PUBLISH_CHECK", "发布前至少需要上传 1 首音轨");
    }
  }
  const now = Date.now();
  const statements: Array<{ sql: string; args: Array<string | number | null> }> = [];
  statements.push({
    sql: `UPDATE works SET title = ?, circle = ?, description = ?, language = ?, maturity = ?, is_featured = ?, updated_at = ? WHERE id = ?`,
    args: [
      input.title,
      input.circle,
      input.description,
      input.language,
      input.maturity,
      input.isFeatured ? 1 : 0,
      now,
      workId,
    ],
  });
  if (requestedStatus === "published") {
    statements.push({
      sql: "UPDATE works SET status = 'published', published_at = COALESCE(published_at, ?) WHERE id = ?",
      args: [now, workId],
    });
  } else if (requestedStatus === "draft") {
    statements.push({ sql: "UPDATE works SET status = 'draft' WHERE id = ?", args: [workId] });
  }
  statements.push({ sql: "DELETE FROM work_tags WHERE work_id = ?", args: [workId] });
  for (const tag of input.tags) {
    statements.push({ sql: "INSERT OR IGNORE INTO work_tags(work_id, tag) VALUES(?, ?)", args: [workId, tag] });
  }
  statements.push({ sql: "DELETE FROM work_performers WHERE work_id = ?", args: [workId] });
  input.performers.forEach((name, index) => {
    statements.push({
      sql: "INSERT OR IGNORE INTO work_performers(work_id, name, position) VALUES(?, ?, ?)",
      args: [workId, name, index],
    });
  });
  await db.batch(statements, "write");
  return { id: workId, status: requestedStatus ?? undefined };
}

export async function attachCover(
  workId: string,
  input: { key: string; contentType: string; sizeBytes?: number },
) {
  const db = await ensureDb();
  const current = await assertWorkExists(workId);
  if (!input.key.startsWith(`covers/${workId}/`)) {
    throw new ApiError(400, "INVALID_UPLOAD_KEY", "封面上传路径与作品不匹配");
  }
  const head = await headStorageObject(input.key);
  if (!head) throw new ApiError(400, "UPLOAD_INCOMPLETE", "未找到已上传的封面文件，请重新上传");
  const newSize = head.sizeBytes || Math.max(0, input.sizeBytes ?? 0);
  if (newSize <= 0) throw new ApiError(400, "EMPTY_UPLOAD", "封面文件为空");
  const used = await catalogStorageBytes(db);
  if (used + newSize > storageLimitBytes()) {
    await deleteStorageObject(input.key).catch(() => undefined);
    throw new ApiError(413, "STORAGE_LIMIT", "目录资源将超过免费存储预算，请先删除旧素材或提高预算");
  }
  // 旧封面大小在更新时被替换，先读取以便准确反映净增量。
  const oldResult = await db.execute({ sql: "SELECT cover_size_bytes FROM works WHERE id = ?", args: [workId] });
  const oldSize = n(oldResult.rows[0]?.cover_size_bytes);
  if (used - oldSize + newSize > storageLimitBytes()) {
    await deleteStorageObject(input.key).catch(() => undefined);
    throw new ApiError(413, "STORAGE_LIMIT", "目录资源将超过免费存储预算，请先删除旧素材或提高预算");
  }
  await db.execute({
    sql: "UPDATE works SET cover_key = ?, cover_type = ?, cover_size_bytes = ?, updated_at = ? WHERE id = ?",
    args: [input.key, input.contentType, newSize, Date.now(), workId],
  });
  if (current.coverKey && current.coverKey !== input.key) {
    await deleteStorageObject(current.coverKey).catch((error) => {
      console.error("[qisheng] 旧封面清理失败", error);
    });
  }
  return { coverUrl: await createAssetUrl(input.key), sizeBytes: newSize };
}

export async function addTrack(
  workId: string,
  input: { key: string; title: unknown; contentType: string; sizeBytes?: number; durationSeconds: unknown },
) {
  const db = await ensureDb();
  await assertWorkExists(workId);
  if (!input.key.startsWith(`audio/${workId}/`)) {
    throw new ApiError(400, "INVALID_UPLOAD_KEY", "音频上传路径与作品不匹配");
  }
  if (!isAllowedAudioType(input.contentType)) {
    throw new ApiError(400, "VALIDATION_ERROR", "不支持的音频格式");
  }
  const title = parseTrackTitle(input.title);
  const durationSeconds = parseDurationSeconds(input.durationSeconds);
  const head = await headStorageObject(input.key);
  if (!head) throw new ApiError(400, "UPLOAD_INCOMPLETE", "未找到已上传的音频文件，请重新上传");
  const sizeBytes = head.sizeBytes || Math.max(0, input.sizeBytes ?? 0);
  if (sizeBytes <= 0) throw new ApiError(400, "EMPTY_UPLOAD", "音频文件为空");
  const used = await catalogStorageBytes(db);
  if (used + sizeBytes > storageLimitBytes()) {
    await deleteStorageObject(input.key).catch(() => undefined);
    throw new ApiError(413, "STORAGE_LIMIT", "目录资源将超过免费存储预算，请先删除旧素材");
  }
  const maxResult = await db.execute({
    sql: "SELECT COALESCE(MAX(track_number), 0) AS max_no, COUNT(*) AS count FROM tracks WHERE work_id = ?",
    args: [workId],
  });
  if (n(maxResult.rows[0]?.count) >= 60) {
    await deleteStorageObject(input.key).catch(() => undefined);
    throw new ApiError(400, "TRACK_LIMIT", "单部作品最多支持 60 首音轨");
  }
  const now = Date.now();
  const trackId = `trk_${crypto.randomUUID().replace(/-/g, "")}`;
  await db.batch(
    [
      {
        sql: `INSERT INTO tracks(id, work_id, title, storage_key, content_type, size_bytes, duration_seconds, track_number, created_at)
          VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          trackId,
          workId,
          title,
          input.key,
          input.contentType,
          sizeBytes,
          durationSeconds,
          n(maxResult.rows[0]?.max_no) + 1,
          now,
        ],
      },
      { sql: "UPDATE works SET updated_at = ? WHERE id = ?", args: [now, workId] },
    ],
    "write",
  );
  return { id: trackId, title, sizeBytes, durationSeconds, contentType: input.contentType, storageKey: input.key };
}

export async function updateTrack(trackId: string, raw: Record<string, unknown>) {
  const db = await ensureDb();
  const result = await db.execute({ sql: "SELECT id, work_id FROM tracks WHERE id = ? LIMIT 1", args: [trackId] });
  const track = result.rows[0];
  if (!track) throw new ApiError(404, "TRACK_NOT_FOUND", "音轨不存在");
  const updates: string[] = [];
  const args: Array<string | number> = [];
  if (raw.title !== undefined) {
    updates.push("title = ?");
    args.push(parseTrackTitle(raw.title));
  }
  if (raw.durationSeconds !== undefined) {
    updates.push("duration_seconds = ?");
    args.push(parseDurationSeconds(raw.durationSeconds));
  }
  if (updates.length === 0) throw new ApiError(400, "VALIDATION_ERROR", "没有可更新的音轨字段");
  args.push(trackId);
  await db.batch(
    [
      { sql: `UPDATE tracks SET ${updates.join(", ")} WHERE id = ?`, args },
      { sql: "UPDATE works SET updated_at = ? WHERE id = ?", args: [Date.now(), s(track.work_id)] },
    ],
    "write",
  );
}

async function reorderRemainingTracks(workId: string) {
  const db = await ensureDb();
  const result = await db.execute({
    sql: "SELECT id FROM tracks WHERE work_id = ? ORDER BY track_number ASC, created_at ASC",
    args: [workId],
  });
  const statements = result.rows.map((row, index) => ({
    sql: "UPDATE tracks SET track_number = ? WHERE id = ?",
    args: [index + 1, s(row.id)],
  }));
  if (statements.length > 0) await db.batch(statements, "write");
}

export async function deleteTrack(trackId: string) {
  const db = await ensureDb();
  const result = await db.execute({
    sql: `SELECT t.id, t.work_id, t.storage_key, w.status AS work_status,
        (SELECT COUNT(*) FROM tracks t2 WHERE t2.work_id = t.work_id) AS work_track_count
      FROM tracks t JOIN works w ON w.id = t.work_id WHERE t.id = ? LIMIT 1`,
    args: [trackId],
  });
  const track = result.rows[0];
  if (!track) throw new ApiError(404, "TRACK_NOT_FOUND", "音轨不存在");
  if (s(track.work_status) === "published" && n(track.work_track_count) <= 1) {
    throw new ApiError(400, "PUBLISH_CHECK", "已发布作品至少需要保留 1 首音轨，请先撤回为草稿再删除");
  }
  await deleteStorageObject(s(track.storage_key));
  await db.execute({ sql: "DELETE FROM tracks WHERE id = ?", args: [trackId] });
  await reorderRemainingTracks(s(track.work_id));
  await db.execute({ sql: "UPDATE works SET updated_at = ? WHERE id = ?", args: [Date.now(), s(track.work_id)] });
  return { workId: s(track.work_id) };
}

export async function reorderTracks(workId: string, trackIds: unknown) {
  const db = await ensureDb();
  if (!Array.isArray(trackIds) || !trackIds.every((id) => typeof id === "string")) {
    throw new ApiError(400, "VALIDATION_ERROR", "音轨顺序格式不正确");
  }
  const ids = trackIds as string[];
  const result = await db.execute({ sql: "SELECT id FROM tracks WHERE work_id = ?", args: [workId] });
  const existing = result.rows.map((row) => s(row.id));
  if (ids.length !== existing.length || new Set(ids).size !== ids.length || ids.some((id) => !existing.includes(id))) {
    throw new ApiError(400, "VALIDATION_ERROR", "音轨列表已变化，请刷新后重试");
  }
  await db.batch(
    [
      ...ids.map((id, index) => ({ sql: "UPDATE tracks SET track_number = ? WHERE id = ? AND work_id = ?", args: [index + 1, id, workId] })),
      { sql: "UPDATE works SET updated_at = ? WHERE id = ?", args: [Date.now(), workId] },
    ],
    "write",
  );
}

export async function deleteWork(workId: string) {
  const db = await ensureDb();
  const work = await db.execute({ sql: "SELECT cover_key FROM works WHERE id = ? LIMIT 1", args: [workId] });
  if (work.rows.length === 0) throw new ApiError(404, "WORK_NOT_FOUND", "作品不存在");
  const tracks = await db.execute({ sql: "SELECT storage_key FROM tracks WHERE work_id = ?", args: [workId] });
  const keys = [
    work.rows[0]?.cover_key ? s(work.rows[0].cover_key) : null,
    ...tracks.rows.map((row) => s(row.storage_key)),
  ].filter((key): key is string => Boolean(key));
  for (const key of keys) {
    await deleteStorageObject(key);
  }
  await db.execute({ sql: "DELETE FROM works WHERE id = ?", args: [workId] });
}

export async function getAdminDashboard() {
  const db = await ensureDb();
  const month = monthKey();
  const [workCounts, userCounts, trackCounts, storage, monthUsage, topWorks, recentWorks, recentUsers, dailySessions] =
    await Promise.all([
      db.execute("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END), 0) AS published FROM works"),
      db.execute("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END), 0) AS admins, COALESCE(SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END), 0) AS suspended FROM users"),
      db.execute("SELECT COUNT(*) AS total FROM tracks"),
      db.execute(`SELECT
        (SELECT COALESCE(SUM(size_bytes), 0) FROM tracks WHERE storage_key NOT LIKE 'demo/%') AS audio_bytes,
        (SELECT COALESCE(SUM(cover_size_bytes), 0) FROM works WHERE cover_key IS NOT NULL AND cover_key NOT LIKE 'demo/%') AS cover_bytes`),
      db.execute({ sql: "SELECT bytes_reserved, sessions_count FROM monthly_usage WHERE month = ?", args: [month] }),
      db.execute(`SELECT w.id, w.title, w.circle, w.status, w.play_count,
        (SELECT COUNT(*) FROM favorites f WHERE f.work_id = w.id) AS favorite_count
        FROM works w ORDER BY w.play_count DESC, w.updated_at DESC LIMIT 5`),
      db.execute("SELECT id, title, status, updated_at FROM works ORDER BY updated_at DESC LIMIT 5"),
      db.execute("SELECT id, display_name, email, role, status, created_at FROM users ORDER BY created_at DESC LIMIT 5"),
      db.execute({ sql: "SELECT COALESCE(SUM(sessions_count), 0) AS sessions FROM daily_usage WHERE day = ?", args: [dayKey()] }),
    ]);
  return {
    works: { total: n(workCounts.rows[0]?.total), published: n(workCounts.rows[0]?.published) },
    users: {
      total: n(userCounts.rows[0]?.total),
      admins: n(userCounts.rows[0]?.admins),
      suspended: n(userCounts.rows[0]?.suspended),
    },
    tracks: n(trackCounts.rows[0]?.total),
    storageBytes: n(storage.rows[0]?.audio_bytes) + n(storage.rows[0]?.cover_bytes),
    monthUsage: {
      month,
      bytesReserved: n(monthUsage.rows[0]?.bytes_reserved),
      sessionsCount: n(monthUsage.rows[0]?.sessions_count),
    },
    topWorks: topWorks.rows.map((row) => ({
      id: s(row.id),
      title: s(row.title),
      circle: s(row.circle),
      status: s(row.status),
      playCount: n(row.play_count),
      favoriteCount: n(row.favorite_count),
    })),
    recentWorks: recentWorks.rows.map((row) => ({
      id: s(row.id),
      title: s(row.title),
      status: s(row.status),
      updatedAt: n(row.updated_at),
    })),
    recentUsers: recentUsers.rows.map((row) => ({
      id: s(row.id),
      displayName: s(row.display_name),
      email: s(row.email),
      role: s(row.role),
      status: s(row.status),
      createdAt: n(row.created_at),
    })),
    sessionsToday: n(dailySessions.rows[0]?.sessions),
  };
}
