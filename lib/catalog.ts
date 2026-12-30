import { ApiError } from "./http";
import { ensureDb } from "./db";
import { createAssetUrl } from "./storage";
import { clamp } from "./utils";

export type WorkCard = {
  id: string;
  title: string;
  circle: string;
  description: string;
  language: string;
  maturity: "all" | "adult";
  isFeatured: boolean;
  coverUrl: string | null;
  tags: string[];
  performers: string[];
  trackCount: number;
  totalDuration: number;
  playCount: number;
  favoriteCount: number;
  isFavorited: boolean;
  publishedAt: number | null;
  createdAt: number;
  updatedAt: number;
};

export type PublicTrack = {
  id: string;
  title: string;
  durationSeconds: number;
  trackNumber: number;
  sizeBytes: number;
};

export type WorkDetail = WorkCard & {
  tracks: PublicTrack[];
  progress: Record<string, number>;
};

export type WorkSort = "latest" | "popular" | "favorites" | "longest";

export type WorkQuery = {
  q?: string;
  tag?: string;
  creator?: string;
  performer?: string;
  sort?: WorkSort;
  page?: number;
  pageSize?: number;
  includeAdult?: boolean;
  userId?: string | null;
  featuredOnly?: boolean;
  favoritesOnly?: boolean;
};

const SORTS: Record<WorkSort, string> = {
  latest: "COALESCE(w.published_at, w.created_at) DESC, w.created_at DESC, w.id DESC",
  popular: "w.play_count DESC, (SELECT COUNT(*) FROM favorites f WHERE f.work_id = w.id) DESC, COALESCE(w.published_at, w.created_at) DESC",
  favorites: "(SELECT COUNT(*) FROM favorites f WHERE f.work_id = w.id) DESC, w.play_count DESC, COALESCE(w.published_at, w.created_at) DESC",
  longest: "(SELECT COALESCE(SUM(t.duration_seconds), 0) FROM tracks t WHERE t.work_id = w.id) DESC, w.play_count DESC",
};

const BASE_SELECT = `
  SELECT w.id, w.title, w.circle, w.description, w.cover_key, w.language, w.maturity,
    w.is_featured, w.play_count, w.published_at, w.created_at, w.updated_at,
    (SELECT COUNT(*) FROM tracks t WHERE t.work_id = w.id) AS track_count,
    (SELECT COALESCE(SUM(t.duration_seconds), 0) FROM tracks t WHERE t.work_id = w.id) AS total_duration,
    (SELECT COUNT(*) FROM favorites f WHERE f.work_id = w.id) AS favorite_count,
    CASE WHEN ? IS NULL THEN 0 ELSE (SELECT COUNT(*) FROM favorites f WHERE f.work_id = w.id AND f.user_id = ?) END AS is_favorited
  FROM works w
`;

function n(value: unknown) {
  return Number(value ?? 0);
}

function s(value: unknown) {
  return String(value ?? "");
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

type MapRow = { work_id: string; value: string };

async function attachRelations(
  rows: Array<Record<string, unknown>>,
  userId: string | null | undefined,
  includeProgressForWorkId?: string,
): Promise<WorkCard[]> {
  if (rows.length === 0) return [];
  const db = await ensureDb();
  const ids = rows.map((row) => s(row.id));
  const placeholders = ids.map(() => "?").join(",");
  const [tagResult, performerResult] = await Promise.all([
    db.execute({
      sql: `SELECT work_id, tag AS value FROM work_tags WHERE work_id IN (${placeholders}) ORDER BY tag`,
      args: ids,
    }),
    db.execute({
      sql: `SELECT work_id, name AS value FROM work_performers WHERE work_id IN (${placeholders}) ORDER BY position, name`,
      args: ids,
    }),
  ]);
  const tags = new Map<string, string[]>();
  const performers = new Map<string, string[]>();
  for (const row of tagResult.rows as unknown as MapRow[]) {
    const list = tags.get(row.work_id) ?? [];
    list.push(row.value);
    tags.set(row.work_id, list);
  }
  for (const row of performerResult.rows as unknown as MapRow[]) {
    const list = performers.get(row.work_id) ?? [];
    list.push(row.value);
    performers.set(row.work_id, list);
  }
  const covers = await Promise.all(rows.map((row) => createAssetUrl(row.cover_key ? s(row.cover_key) : null)));
  const cards = rows.map((row, index) => ({
    id: s(row.id),
    title: s(row.title),
    circle: s(row.circle),
    description: s(row.description),
    language: s(row.language),
    maturity: row.maturity === "adult" ? ("adult" as const) : ("all" as const),
    isFeatured: Boolean(n(row.is_featured)),
    coverUrl: covers[index],
    tags: tags.get(s(row.id)) ?? [],
    performers: performers.get(s(row.id)) ?? [],
    trackCount: n(row.track_count),
    totalDuration: n(row.total_duration),
    playCount: n(row.play_count),
    favoriteCount: n(row.favorite_count),
    isFavorited: Boolean(n(row.is_favorited)),
    publishedAt: row.published_at === null || row.published_at === undefined ? null : n(row.published_at),
    createdAt: n(row.created_at),
    updatedAt: n(row.updated_at),
  }));
  if (includeProgressForWorkId) {
    // 该函数只负责卡片关系；进度在 getPublicWork 单独查询。
    void includeProgressForWorkId;
  }
  void userId;
  return cards;
}

export async function listPublicWorks(query: WorkQuery = {}) {
  const db = await ensureDb();
  const userId = query.userId ?? null;
  const pageSize = clamp(Math.round(query.pageSize ?? 12), 1, 24);
  const page = Math.max(1, Math.round(query.page ?? 1));
  const sort: WorkSort = query.sort && SORTS[query.sort] ? query.sort : "latest";
  const includeAdult = query.includeAdult ? 1 : 0;

  const where: string[] = ["w.status = 'published'", "(? = 1 OR w.maturity = 'all')"];
  const whereArgs: Array<string | number | null> = [includeAdult];

  if (query.favoritesOnly) {
    if (!userId) {
      return { items: [] as WorkCard[], total: 0, page: 1, pages: 0, pageSize };
    }
    where.push("EXISTS (SELECT 1 FROM favorites fav WHERE fav.user_id = ? AND fav.work_id = w.id)");
    whereArgs.push(userId);
  }
  if (query.featuredOnly) {
    where.push("w.is_featured = 1");
  }
  if (query.tag) {
    where.push("EXISTS (SELECT 1 FROM work_tags wt WHERE wt.work_id = w.id AND wt.tag = ?)");
    whereArgs.push(query.tag);
  }
  if (query.creator) {
    where.push("w.circle = ?");
    whereArgs.push(query.creator);
  }
  if (query.performer) {
    where.push("EXISTS (SELECT 1 FROM work_performers wp WHERE wp.work_id = w.id AND wp.name = ?)");
    whereArgs.push(query.performer);
  }
  const q = query.q?.trim().slice(0, 80);
  if (q) {
    const like = `%${escapeLike(q)}%`;
    where.push(`(w.title LIKE ? ESCAPE '\\' OR w.circle LIKE ? ESCAPE '\\' OR w.description LIKE ? ESCAPE '\\'
      OR EXISTS (SELECT 1 FROM work_tags wt WHERE wt.work_id = w.id AND wt.tag LIKE ? ESCAPE '\\')
      OR EXISTS (SELECT 1 FROM work_performers wp WHERE wp.work_id = w.id AND wp.name LIKE ? ESCAPE '\\'))`);
    whereArgs.push(like, like, like, like, like);
  }
  const whereSql = where.join(" AND ");
  const countResult = await db.execute({
    sql: `SELECT COUNT(*) AS total FROM works w WHERE ${whereSql}`,
    args: whereArgs,
  });
  const total = n(countResult.rows[0]?.total);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pages);
  const offset = (safePage - 1) * pageSize;
  const result = await db.execute({
    sql: `${BASE_SELECT} WHERE ${whereSql} ORDER BY ${SORTS[sort]} LIMIT ? OFFSET ?`,
    args: [userId, userId, ...whereArgs, pageSize, offset],
  });
  const items = await attachRelations(result.rows as unknown as Array<Record<string, unknown>>, userId);
  return { items, total, page: safePage, pages, pageSize };
}

export async function getPublicWork(
  workId: string,
  options: { userId?: string | null; includeAdult?: boolean } = {},
): Promise<WorkDetail | null> {
  const db = await ensureDb();
  const userId = options.userId ?? null;
  const result = await db.execute({
    sql: `${BASE_SELECT} WHERE w.id = ? AND w.status = 'published' AND (? = 1 OR w.maturity = 'all') LIMIT 1`,
    args: [userId, userId, workId, options.includeAdult ? 1 : 0],
  });
  const row = result.rows[0] as unknown as Record<string, unknown> | undefined;
  if (!row) return null;
  const [card] = await attachRelations([row], userId);
  if (!card) return null;
  const trackResult = await db.execute({
    sql: "SELECT id, title, duration_seconds, track_number, size_bytes FROM tracks WHERE work_id = ? ORDER BY track_number ASC, created_at ASC",
    args: [workId],
  });
  const tracks: PublicTrack[] = trackResult.rows.map((track) => ({
    id: s(track.id),
    title: s(track.title),
    durationSeconds: n(track.duration_seconds),
    trackNumber: n(track.track_number),
    sizeBytes: n(track.size_bytes),
  }));
  const progress: Record<string, number> = {};
  if (userId) {
    const progressResult = await db.execute({
      sql: "SELECT track_id, position_seconds FROM play_progress WHERE user_id = ? AND work_id = ?",
      args: [userId, workId],
    });
    for (const item of progressResult.rows) {
      progress[s(item.track_id)] = n(item.position_seconds);
    }
  }
  return { ...card, tracks, progress };
}

export async function toggleFavorite(userId: string, workId: string, includeAdult: boolean) {
  const db = await ensureDb();
  const work = await db.execute({
    sql: "SELECT id FROM works WHERE id = ? AND status = 'published' AND (? = 1 OR maturity = 'all') LIMIT 1",
    args: [workId, includeAdult ? 1 : 0],
  });
  if (work.rows.length === 0) {
    throw new ApiError(404, "WORK_NOT_FOUND", "作品不存在或尚未发布");
  }
  const existing = await db.execute({
    sql: "SELECT 1 AS found FROM favorites WHERE user_id = ? AND work_id = ? LIMIT 1",
    args: [userId, workId],
  });
  let favorited: boolean;
  if (existing.rows.length > 0) {
    await db.execute({ sql: "DELETE FROM favorites WHERE user_id = ? AND work_id = ?", args: [userId, workId] });
    favorited = false;
  } else {
    await db.execute({
      sql: "INSERT OR IGNORE INTO favorites(user_id, work_id, created_at) VALUES(?, ?, ?)",
      args: [userId, workId, Date.now()],
    });
    favorited = true;
  }
  const countResult = await db.execute({
    sql: "SELECT COUNT(*) AS count FROM favorites WHERE work_id = ?",
    args: [workId],
  });
  return { favorited, count: n(countResult.rows[0]?.count) };
}

export async function getCatalogStats(includeAdult: boolean) {
  const db = await ensureDb();
  const result = await db.execute({
    sql: `SELECT
      (SELECT COUNT(*) FROM works WHERE status = 'published' AND (? = 1 OR maturity = 'all')) AS works,
      (SELECT COUNT(*) FROM tracks t JOIN works w ON w.id = t.work_id WHERE w.status = 'published' AND (? = 1 OR w.maturity = 'all')) AS tracks,
      (SELECT COUNT(DISTINCT circle) FROM works WHERE status = 'published' AND (? = 1 OR maturity = 'all')) AS creators,
      (SELECT COALESCE(SUM(t.duration_seconds), 0) FROM tracks t JOIN works w ON w.id = t.work_id WHERE w.status = 'published' AND (? = 1 OR w.maturity = 'all')) AS duration`,
    args: [includeAdult ? 1 : 0, includeAdult ? 1 : 0, includeAdult ? 1 : 0, includeAdult ? 1 : 0],
  });
  const row = result.rows[0];
  return {
    works: n(row?.works),
    tracks: n(row?.tracks),
    creators: n(row?.creators),
    duration: n(row?.duration),
  };
}

export async function getDiscoverData(includeAdult: boolean) {
  const db = await ensureDb();
  const gate = includeAdult ? 1 : 0;
  const [tagsResult, creatorsResult, performersResult] = await Promise.all([
    db.execute({
      sql: `SELECT wt.tag AS name, COUNT(DISTINCT wt.work_id) AS works
        FROM work_tags wt JOIN works w ON w.id = wt.work_id
        WHERE w.status = 'published' AND (? = 1 OR w.maturity = 'all')
        GROUP BY wt.tag ORDER BY works DESC, wt.tag ASC LIMIT 32`,
      args: [gate],
    }),
    db.execute({
      sql: `SELECT w.circle AS name, COUNT(*) AS works, COALESCE(SUM(w.play_count), 0) AS plays
        FROM works w WHERE w.status = 'published' AND (? = 1 OR w.maturity = 'all')
        GROUP BY w.circle ORDER BY works DESC, plays DESC LIMIT 24`,
      args: [gate],
    }),
    db.execute({
      sql: `SELECT wp.name AS name, COUNT(DISTINCT wp.work_id) AS works
        FROM work_performers wp JOIN works w ON w.id = wp.work_id
        WHERE w.status = 'published' AND (? = 1 OR w.maturity = 'all')
        GROUP BY wp.name ORDER BY works DESC, wp.name ASC LIMIT 24`,
      args: [gate],
    }),
  ]);
  return {
    tags: tagsResult.rows.map((row) => ({ name: s(row.name), works: n(row.works) })),
    creators: creatorsResult.rows.map((row) => ({ name: s(row.name), works: n(row.works), plays: n(row.plays) })),
    performers: performersResult.rows.map((row) => ({ name: s(row.name), works: n(row.works) })),
  };
}
