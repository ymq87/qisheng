import { GB } from "./config";
import { ensureDb } from "./db";
import { clamp } from "./utils";

export type AppSettings = {
  dailyListeningMinutes: number;
  maxConcurrentStreams: number;
  monthlyTrafficGB: number;
  registrationEnabled: boolean;
};

export function defaultSettings(): AppSettings {
  const daily = Number(process.env.DEFAULT_DAILY_MINUTES ?? 90);
  const concurrent = Number(process.env.DEFAULT_MAX_CONCURRENT_STREAMS ?? 2);
  const traffic = Number(process.env.DEFAULT_MONTHLY_TRAFFIC_GB ?? 7.5);
  return {
    dailyListeningMinutes: Math.round(Number.isFinite(daily) ? clamp(daily, 5, 720) : 90),
    maxConcurrentStreams: Math.round(Number.isFinite(concurrent) ? clamp(concurrent, 1, 8) : 2),
    monthlyTrafficGB: Number.isFinite(traffic) ? Math.round(clamp(traffic, 0.5, 100) * 100) / 100 : 7.5,
    registrationEnabled: process.env.ALLOW_REGISTRATION !== "false",
  };
}

export async function getSettings(): Promise<AppSettings> {
  const db = await ensureDb();
  const result = await db.execute("SELECT key, value FROM settings");
  const settings = defaultSettings();
  for (const row of result.rows) {
    const key = String(row.key);
    const value = String(row.value);
    if (key === "dailyListeningMinutes" && Number.isFinite(Number(value))) {
      settings.dailyListeningMinutes = clamp(Math.round(Number(value)), 5, 720);
    } else if (key === "maxConcurrentStreams" && Number.isFinite(Number(value))) {
      settings.maxConcurrentStreams = clamp(Math.round(Number(value)), 1, 8);
    } else if (key === "monthlyTrafficGB" && Number.isFinite(Number(value))) {
      settings.monthlyTrafficGB = Math.round(clamp(Number(value), 0.5, 100) * 100) / 100;
    } else if (key === "registrationEnabled") {
      settings.registrationEnabled = value === "true";
    }
  }
  return settings;
}

export async function saveSettings(settings: AppSettings) {
  const db = await ensureDb();
  const entries: Array<[string, string]> = [
    ["dailyListeningMinutes", String(settings.dailyListeningMinutes)],
    ["maxConcurrentStreams", String(settings.maxConcurrentStreams)],
    ["monthlyTrafficGB", String(settings.monthlyTrafficGB)],
    ["registrationEnabled", String(settings.registrationEnabled)],
  ];
  await db.batch(
    entries.map(([key, value]) => ({
      sql: "INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      args: [key, value],
    })),
    "write",
  );
  return settings;
}

export function monthlyTrafficBytes(settings: AppSettings) {
  return Math.floor(settings.monthlyTrafficGB * GB);
}
