import {
  ALLOWED_LANGUAGES,
  ALLOWED_MATURITY,
  AUDIO_TYPES,
  COVER_TYPES,
  MAX_ACTIVE_SESSIONS_PER_USER,
  maxAudioBytes,
  maxCoverBytes,
} from "./config";
import { ApiError } from "./http";
import { normalizeEmail, parseList } from "./utils";

export type WorkInput = {
  title: string;
  circle: string;
  description: string;
  language: string;
  maturity: "all" | "adult";
  isFeatured: boolean;
  tags: string[];
  performers: string[];
};

function fail(message: string): never {
  throw new ApiError(400, "VALIDATION_ERROR", message);
}

function text(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== "string") fail(`${label}格式不正确`);
  const cleaned = value.replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (cleaned.length < min) fail(`${label}至少需要 ${min} 个字符`);
  if (cleaned.length > max) fail(`${label}不能超过 ${max} 个字符`);
  return cleaned;
}

function listFrom(value: unknown, label: string, maxItems: number, maxLength: number) {
  const raw = Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string").join(",")
    : typeof value === "string"
      ? value
      : "";
  const items = parseList(raw, maxItems + 1);
  if (items.length > maxItems) fail(`${label}最多 ${maxItems} 个`);
  for (const item of items) {
    if (item.length > maxLength) fail(`单个${label}不能超过 ${maxLength} 个字符`);
    if (/[\u0000-\u001F\u007F<>]/.test(item)) fail(`${label}包含不支持的字符`);
  }
  return items;
}

export function parseWorkInput(raw: Record<string, unknown>): WorkInput {
  const title = text(raw.title, "作品标题", 1, 80);
  const circle = text(raw.circle, "创作者 / 社团", 1, 60);
  const description = text(raw.description ?? "", "作品简介", 0, 4000);
  const language = typeof raw.language === "string" ? raw.language : "zh-CN";
  if (!(ALLOWED_LANGUAGES as readonly string[]).includes(language)) fail("不支持的语言选项");
  const maturity = typeof raw.maturity === "string" ? raw.maturity : "all";
  if (!(ALLOWED_MATURITY as readonly string[]).includes(maturity)) fail("不支持的内容分级");
  const tags = listFrom(raw.tags, "标签", 12, 16);
  const performers = listFrom(raw.performers, "演职员", 12, 30);
  return {
    title,
    circle,
    description,
    language,
    maturity: maturity as "all" | "adult",
    isFeatured: raw.isFeatured === true || raw.isFeatured === "true" || raw.isFeatured === 1,
    tags,
    performers,
  };
}

export type RegisterInput = {
  displayName: string;
  email: string;
  password: string;
};

export function parseRegisterInput(raw: Record<string, unknown>): RegisterInput {
  const displayName = text(raw.displayName, "昵称", 2, 24).replace(/\s+/g, " ");
  const emailRaw = typeof raw.email === "string" ? normalizeEmail(raw.email) : "";
  if (!emailRaw || emailRaw.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailRaw)) {
    fail("请输入有效的邮箱地址");
  }
  if (typeof raw.password !== "string") fail("请输入密码");
  validatePassword(raw.password);
  if (raw.password !== raw.confirmPassword) fail("两次输入的密码不一致");
  return { displayName, email: emailRaw, password: raw.password };
}

export function validatePassword(password: string) {
  if (password.length < 10) fail("密码至少需要 10 个字符");
  if (password.length > 128) fail("密码不能超过 128 个字符");
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    fail("密码需要同时包含字母和数字");
  }
}

export function parseLoginInput(raw: Record<string, unknown>) {
  const email = typeof raw.email === "string" ? normalizeEmail(raw.email) : "";
  const password = typeof raw.password === "string" ? raw.password : "";
  if (!email || !password) fail("请输入邮箱和密码");
  if (email.length > 254 || password.length > 128) fail("邮箱或密码不正确");
  return { email, password };
}

export function parseDisplayName(value: unknown) {
  return text(value, "昵称", 2, 24).replace(/\s+/g, " ");
}

export function parseTrackTitle(value: unknown) {
  return text(value, "音轨标题", 1, 120);
}

export function parseDurationSeconds(value: unknown) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 12 * 3600) {
    fail("音轨时长应在 1 秒到 12 小时之间");
  }
  return Math.round(seconds);
}

export function isAllowedAudioType(contentType: string) {
  return Object.prototype.hasOwnProperty.call(AUDIO_TYPES, contentType);
}

export function isAllowedCoverType(contentType: string) {
  return Object.prototype.hasOwnProperty.call(COVER_TYPES, contentType);
}

export function parseUploadRequest(raw: Record<string, unknown>) {
  const workId = typeof raw.workId === "string" ? raw.workId.trim() : "";
  const kind = raw.kind === "cover" ? "cover" : raw.kind === "audio" ? "audio" : null;
  const contentType = typeof raw.contentType === "string" ? raw.contentType.trim().toLowerCase() : "";
  const sizeBytes = Number(raw.sizeBytes);
  if (!/^QS-[A-Z0-9]{6}$/.test(workId)) fail("作品编号不正确");
  if (!kind) fail("未知的上传类型");
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) fail("文件大小不正确");
  if (kind === "audio") {
    if (!isAllowedAudioType(contentType)) fail("音频仅支持 MP3、WAV、M4A、OGG、WEBM、FLAC");
    if (sizeBytes > maxAudioBytes()) {
      fail(`单个音频不能超过 ${Math.round(maxAudioBytes() / 1024 / 1024)} MB`);
    }
  } else {
    if (!isAllowedCoverType(contentType)) fail("封面仅支持 JPG、PNG、WEBP");
    if (sizeBytes > maxCoverBytes()) fail("封面不能超过 5 MB");
  }
  return { workId, kind, contentType, sizeBytes: Math.round(sizeBytes) } as const;
}

export function parseSettingsInput(raw: Record<string, unknown>) {
  const dailyListeningMinutes = Number(raw.dailyListeningMinutes);
  const maxConcurrentStreams = Number(raw.maxConcurrentStreams);
  const monthlyTrafficGB = Number(raw.monthlyTrafficGB);
  if (!Number.isFinite(dailyListeningMinutes) || dailyListeningMinutes < 5 || dailyListeningMinutes > 720) {
    fail("每日收听时长应在 5 到 720 分钟之间");
  }
  if (
    !Number.isFinite(maxConcurrentStreams) ||
    !Number.isInteger(maxConcurrentStreams) ||
    maxConcurrentStreams < 1 ||
    maxConcurrentStreams > MAX_ACTIVE_SESSIONS_PER_USER
  ) {
    fail(`同时播放数应为 1 到 ${MAX_ACTIVE_SESSIONS_PER_USER} 的整数`);
  }
  if (!Number.isFinite(monthlyTrafficGB) || monthlyTrafficGB < 0.5 || monthlyTrafficGB > 100) {
    fail("每月流量预算应在 0.5 到 100 GB 之间");
  }
  return {
    dailyListeningMinutes: Math.round(dailyListeningMinutes),
    maxConcurrentStreams,
    monthlyTrafficGB: Math.round(monthlyTrafficGB * 100) / 100,
    registrationEnabled: raw.registrationEnabled === true,
  };
}
