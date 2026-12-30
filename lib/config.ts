export const APP_NAME = "栖声";
export const APP_NAME_EN = "QISHENG";
export const SESSION_COOKIE = "qs_session";
export const AGE_COOKIE = "qs_age_ok";

export const SESSION_DAYS = 30;
export const MAX_ACTIVE_SESSIONS_PER_USER = 8;

export const AUDIO_TYPES: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/ogg": "ogg",
  "audio/webm": "webm",
  "audio/flac": "flac",
  "audio/x-flac": "flac",
};

export const COVER_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const ALLOWED_LANGUAGES = ["zh-CN", "zh-TW", "ja-JP", "en-US"] as const;
export const ALLOWED_MATURITY = ["all", "adult"] as const;

export const MB = 1024 * 1024;
export const GB = 1024 * 1024 * 1024;

export function maxAudioBytes() {
  const mb = Number(process.env.MAX_AUDIO_MB ?? 100);
  return (Number.isFinite(mb) && mb > 0 ? Math.min(mb, 1024) : 100) * MB;
}

export function maxCoverBytes() {
  return 5 * MB;
}

export function storageLimitBytes() {
  const gb = Number(process.env.MAX_STORAGE_GB ?? 4.5);
  return (Number.isFinite(gb) && gb > 0 ? Math.min(gb, 5) : 4.5) * GB;
}

export function storageDriver(): "local" | "s3" {
  return process.env.STORAGE_DRIVER?.toLowerCase() === "s3" ? "s3" : "local";
}

export function isDemoKey(key: string | null | undefined): boolean {
  return Boolean(key && key.startsWith("demo/"));
}

export function localDbPath() {
  return process.env.LOCAL_DB_PATH || "data/qisheng.db";
}

export function localStoragePath() {
  return process.env.LOCAL_STORAGE_DIR || "storage";
}

export function hasTursoConfig() {
  return Boolean(process.env.TURSO_DATABASE_URL?.trim());
}

export function isEphemeralDatabase() {
  return !hasTursoConfig();
}

export function isRenderRuntime() {
  return Boolean(process.env.RENDER || process.env.RENDER_EXTERNAL_URL);
}

export function siteUrl() {
  const raw = process.env.APP_URL || (process.env.RENDER_EXTERNAL_URL ? `https://${process.env.RENDER_EXTERNAL_URL.replace(/^https?:\/\//, "")}` : "http://localhost:3000");
  return raw.replace(/\/+$/, "");
}
