import { ensureDb } from "./db";
import { ApiError } from "./http";
import { randomToken, sha256 } from "./password";
import { getSettings, monthlyTrafficBytes } from "./settings";
import { createAssetUrl, createPlaybackUrl } from "./storage";
import { clamp, dayKey, formatMinutes, monthKey } from "./utils";

function n(value: unknown) {
  return Number(value ?? 0);
}

function s(value: unknown) {
  return String(value ?? "");
}

export type PlaybackStartResult = {
  url: string;
  sessionId: string;
  expiresAt: number;
  durationSeconds: number;
  quota: {
    limitSeconds: number;
    usedSeconds: number;
    remainingSeconds: number;
    monthlyUsedBytes: number;
    monthlyBudgetBytes: number;
  };
};

export async function startPlayback(
  userId: string,
  trackId: string,
  options: { allowAdult?: boolean } = {},
): Promise<PlaybackStartResult> {
  const db = await ensureDb();
  const settings = await getSettings();
  const now = Date.now();
  const day = dayKey(now);
  const month = monthKey(now);
  const dailyLimitSeconds = settings.dailyListeningMinutes * 60;
  const monthlyBudgetBytes = monthlyTrafficBytes(settings);
  let token = "";
  let sessionId = "";
  let expiresAt = 0;
  let durationSeconds = 0;
  let storageKey = "";
  let usedSeconds = 0;
  let monthlyUsedBytes = 0;

  const tx = await db.transaction("write");
  try {
    const userResult = await tx.execute({ sql: "SELECT status FROM users WHERE id = ? LIMIT 1", args: [userId] });
    const user = userResult.rows[0];
    if (!user) throw new ApiError(401, "UNAUTHENTICATED", "请先登录后再播放");
    if (s(user.status) !== "active") {
      throw new ApiError(403, "ACCOUNT_SUSPENDED", "该账号已被暂停，无法播放");
    }
    const trackResult = await tx.execute({
      sql: `SELECT t.id, t.work_id, t.storage_key, t.size_bytes, t.duration_seconds,
          w.status AS work_status, w.maturity, w.title AS work_title
        FROM tracks t JOIN works w ON w.id = t.work_id
        WHERE t.id = ? LIMIT 1`,
      args: [trackId],
    });
    const track = trackResult.rows[0];
    if (!track || s(track.work_status) !== "published") {
      throw new ApiError(404, "TRACK_NOT_FOUND", "音轨不存在或尚未发布");
    }
    if (s(track.maturity) === "adult" && !options.allowAdult) {
      throw new ApiError(403, "AGE_CONSENT_REQUIRED", "请先确认已满 18 岁再播放分级作品");
    }
    durationSeconds = Math.max(1, Math.round(n(track.duration_seconds)));
    storageKey = s(track.storage_key);
    const sizeBytes = Math.max(1, Math.round(n(track.size_bytes)));
    const activeExisting = await tx.execute({
      sql: `SELECT id, expires_at FROM play_sessions
        WHERE user_id = ? AND track_id = ? AND revoked_at IS NULL AND expires_at > ?
        ORDER BY expires_at DESC LIMIT 1`,
      args: [userId, trackId, now],
    });
    const existing = activeExisting.rows[0];
    if (existing) {
      token = randomToken(32);
      sessionId = s(existing.id);
      expiresAt = n(existing.expires_at);
      await tx.execute({
        sql: "UPDATE play_sessions SET ticket_hash = ? WHERE id = ?",
        args: [sha256(token), sessionId],
      });
      const usage = await tx.execute({
        sql: "SELECT seconds_reserved FROM daily_usage WHERE user_id = ? AND day = ?",
        args: [userId, day],
      });
      usedSeconds = n(usage.rows[0]?.seconds_reserved);
    } else {
      await tx.execute({
        sql: "INSERT OR IGNORE INTO daily_usage(user_id, day, seconds_reserved, sessions_count) VALUES(?, ?, 0, 0)",
        args: [userId, day],
      });
      await tx.execute({
        sql: "INSERT OR IGNORE INTO monthly_usage(month, bytes_reserved, sessions_count, updated_at) VALUES(?, 0, 0, ?)",
        args: [month, now],
      });
      const activeCountResult = await tx.execute({
        sql: "SELECT COUNT(*) AS count FROM play_sessions WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?",
        args: [userId, now],
      });
      const activeCount = n(activeCountResult.rows[0]?.count);
      const daily = await tx.execute({
        sql: "SELECT seconds_reserved FROM daily_usage WHERE user_id = ? AND day = ?",
        args: [userId, day],
      });
      usedSeconds = n(daily.rows[0]?.seconds_reserved);
      if (activeCount >= settings.maxConcurrentStreams) {
        throw new ApiError(
          429,
          "CONCURRENCY_LIMIT",
          `同时播放的音轨已达 ${settings.maxConcurrentStreams} 个上限，请先暂停并切换到其他音轨，或稍后再试`,
        );
      }
      if (usedSeconds + durationSeconds > dailyLimitSeconds) {
        const remaining = Math.max(0, dailyLimitSeconds - usedSeconds);
        throw new ApiError(
          429,
          "DAILY_LIMIT",
          remaining > 0
            ? `今日还可听 ${formatMinutes(remaining)}，不足以播放这首 ${formatMinutes(durationSeconds)} 的音轨`
            : `今日 ${settings.dailyListeningMinutes} 分钟收听额度已用完，明天再来吧`,
          {
            limitSeconds: dailyLimitSeconds,
            usedSeconds,
            requestedSeconds: durationSeconds,
            remainingSeconds: remaining,
          },
        );
      }
      const monthly = await tx.execute({
        sql: "SELECT bytes_reserved FROM monthly_usage WHERE month = ?",
        args: [month],
      });
      monthlyUsedBytes = n(monthly.rows[0]?.bytes_reserved);
      if (monthlyUsedBytes + sizeBytes > monthlyBudgetBytes) {
        throw new ApiError(
          503,
          "MONTHLY_TRAFFIC_LIMIT",
          "本月站点流量预算已用完，暂时无法开始新的播放，请下月再来或联系站长",
          { monthlyBudgetBytes, monthlyUsedBytes, requestedBytes: sizeBytes },
        );
      }
      sessionId = `pls_${crypto.randomUUID().replace(/-/g, "")}`;
      token = randomToken(32);
      const ttlSeconds = Math.min(Math.max(3600, durationSeconds + 1800), 6 * 3600);
      expiresAt = now + ttlSeconds * 1000;
      await tx.execute({
        sql: "UPDATE daily_usage SET seconds_reserved = seconds_reserved + ?, sessions_count = sessions_count + 1 WHERE user_id = ? AND day = ?",
        args: [durationSeconds, userId, day],
      });
      await tx.execute({
        sql: "UPDATE monthly_usage SET bytes_reserved = bytes_reserved + ?, sessions_count = sessions_count + 1, updated_at = ? WHERE month = ?",
        args: [sizeBytes, now, month],
      });
      await tx.execute({
        sql: `INSERT INTO play_sessions
          (id, user_id, track_id, work_id, ticket_hash, reserved_seconds, reserved_bytes, expires_at, created_at, revoked_at)
          VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        args: [
          sessionId,
          userId,
          trackId,
          s(track.work_id),
          sha256(token),
          durationSeconds,
          sizeBytes,
          expiresAt,
          now,
        ],
      });
      await tx.execute({ sql: "UPDATE works SET play_count = play_count + 1 WHERE id = ?", args: [s(track.work_id)] });
      usedSeconds += durationSeconds;
      monthlyUsedBytes += sizeBytes;
    }
    const monthlyAfter = await tx.execute({
      sql: "SELECT bytes_reserved FROM monthly_usage WHERE month = ?",
      args: [month],
    });
    monthlyUsedBytes = n(monthlyAfter.rows[0]?.bytes_reserved);
    await tx.commit();
  } catch (error) {
    await tx.rollback().catch(() => undefined);
    throw error;
  } finally {
    tx.close();
  }

  const remainingTtl = Math.max(60, Math.floor((expiresAt - Date.now()) / 1000));
  const signedUrl = await createPlaybackUrl(storageKey, remainingTtl);
  const url = signedUrl ?? `/api/playback/stream?ticket=${encodeURIComponent(token)}`;
  return {
    url,
    sessionId,
    expiresAt,
    durationSeconds,
    quota: {
      limitSeconds: dailyLimitSeconds,
      usedSeconds,
      remainingSeconds: Math.max(0, dailyLimitSeconds - usedSeconds),
      monthlyUsedBytes,
      monthlyBudgetBytes,
    },
  };
}

export async function releasePlayback(userId: string, sessionId: string) {
  const db = await ensureDb();
  await db.execute({
    sql: "UPDATE play_sessions SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL",
    args: [Date.now(), sessionId, userId],
  });
}

export async function getLocalStreamTicket(ticket: string) {
  if (!ticket || ticket.length > 200) return null;
  const db = await ensureDb();
  const result = await db.execute({
    sql: `SELECT ps.id, ps.expires_at, t.storage_key, t.content_type, t.size_bytes, t.title, u.status
      FROM play_sessions ps
      JOIN tracks t ON t.id = ps.track_id
      JOIN users u ON u.id = ps.user_id
      WHERE ps.ticket_hash = ? AND ps.revoked_at IS NULL AND ps.expires_at > ? LIMIT 1`,
    args: [sha256(ticket), Date.now()],
  });
  const row = result.rows[0];
  if (!row || s(row.status) !== "active") return null;
  return {
    storageKey: s(row.storage_key),
    contentType: s(row.content_type),
    sizeBytes: n(row.size_bytes),
    title: s(row.title),
  };
}

export async function savePlaybackProgress(userId: string, trackId: string, seconds: number) {
  const db = await ensureDb();
  const result = await db.execute({
    sql: "SELECT id, work_id, duration_seconds FROM tracks WHERE id = ? LIMIT 1",
    args: [trackId],
  });
  const track = result.rows[0];
  if (!track) throw new ApiError(404, "TRACK_NOT_FOUND", "音轨不存在");
  const position = clamp(Number(seconds) || 0, 0, n(track.duration_seconds));
  const now = Date.now();
  await db.batch(
    [
      {
        sql: `INSERT INTO play_progress(user_id, track_id, work_id, position_seconds, updated_at)
          VALUES(?, ?, ?, ?, ?)
          ON CONFLICT(user_id, track_id) DO UPDATE SET
            position_seconds = excluded.position_seconds, updated_at = excluded.updated_at, work_id = excluded.work_id`,
        args: [userId, trackId, s(track.work_id), position, now],
      },
    ],
    "write",
  );
  return { positionSeconds: position, workId: s(track.work_id) };
}

export type HistoryItem = {
  trackId: string;
  workId: string;
  workTitle: string;
  trackTitle: string;
  circle: string;
  coverUrl: string | null;
  positionSeconds: number;
  durationSeconds: number;
  trackNumber: number;
  updatedAt: number;
};

export async function getListeningHistory(userId: string, limit = 30): Promise<HistoryItem[]> {
  const db = await ensureDb();
  const result = await db.execute({
    sql: `SELECT p.track_id, p.work_id, p.position_seconds, p.updated_at, t.title AS track_title, t.duration_seconds, t.track_number,
        w.title AS work_title, w.circle, w.cover_key
      FROM play_progress p
      JOIN tracks t ON t.id = p.track_id
      JOIN works w ON w.id = p.work_id
      WHERE p.user_id = ? AND w.status = 'published'
      ORDER BY p.updated_at DESC LIMIT ?`,
    args: [userId, Math.min(Math.max(limit, 1), 100)],
  });
  return Promise.all(
    result.rows.map(async (row) => ({
      trackId: s(row.track_id),
      workId: s(row.work_id),
      workTitle: s(row.work_title),
      trackTitle: s(row.track_title),
      circle: s(row.circle),
      coverUrl: await createAssetUrl(row.cover_key ? s(row.cover_key) : null, 3600),
      positionSeconds: n(row.position_seconds),
      durationSeconds: n(row.duration_seconds),
      trackNumber: n(row.track_number),
      updatedAt: n(row.updated_at),
    })),
  );
}

export async function getUserAccountSummary(userId: string) {
  const db = await ensureDb();
  const settings = await getSettings();
  const today = dayKey();
  const month = monthKey();
  const [profile, usage, favCount, historyCount, monthUsage] = await Promise.all([
    db.execute({ sql: "SELECT id, email, display_name, role, status, created_at FROM users WHERE id = ? LIMIT 1", args: [userId] }),
    db.execute({ sql: "SELECT seconds_reserved, sessions_count FROM daily_usage WHERE user_id = ? AND day = ?", args: [userId, today] }),
    db.execute({ sql: "SELECT COUNT(*) AS count FROM favorites WHERE user_id = ?", args: [userId] }),
    db.execute({ sql: "SELECT COUNT(*) AS count FROM play_progress WHERE user_id = ?", args: [userId] }),
    db.execute({ sql: "SELECT bytes_reserved, sessions_count FROM monthly_usage WHERE month = ?", args: [month] }),
  ]);
  const row = profile.rows[0];
  return {
    user: {
      id: s(row?.id),
      email: s(row?.email),
      displayName: s(row?.display_name),
      role: row?.role === "admin" ? ("admin" as const) : ("user" as const),
      createdAt: n(row?.created_at),
    },
    settings,
    todaySeconds: n(usage.rows[0]?.seconds_reserved),
    todaySessions: n(usage.rows[0]?.sessions_count),
    dailyLimitSeconds: settings.dailyListeningMinutes * 60,
    favoriteCount: n(favCount.rows[0]?.count),
    historyCount: n(historyCount.rows[0]?.count),
    globalMonthBytes: n(monthUsage.rows[0]?.bytes_reserved),
    globalMonthSessions: n(monthUsage.rows[0]?.sessions_count),
  };
}
