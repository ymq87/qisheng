import { NextResponse } from "next/server";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, ...data }, init);
}

export function jsonError(error: unknown) {
  if (error instanceof ApiError) {
    const headers = new Headers();
    const retryAfter =
      typeof error.details?.retryAfterSeconds === "number"
        ? error.details.retryAfterSeconds
        : undefined;
    if (retryAfter) headers.set("Retry-After", String(retryAfter));
    return NextResponse.json(
      {
        ok: false,
        error: { code: error.code, message: error.message, ...(error.details ?? {}) },
      },
      { status: error.status, headers },
    );
  }
  console.error("[api] unhandled error", error);
  return NextResponse.json(
    { ok: false, error: { code: "INTERNAL_ERROR", message: "服务暂时不可用，请稍后再试" } },
    { status: 500 },
  );
}

export async function readJson(request: Request, maxBytes = 120_000): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "请求格式应为 JSON");
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", "请求内容过大");
  }
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", "请求内容过大");
  }
  if (!text.trim()) {
    throw new ApiError(400, "INVALID_JSON", "缺少请求内容");
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError(400, "INVALID_JSON", "JSON 格式不正确");
  }
}

export function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ApiError(400, "INVALID_INPUT", "提交的数据格式不正确");
  }
  return value as Record<string, unknown>;
}

export function getClientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 80);
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim().slice(0, 80);
  return "local";
}

function originOf(value: string) {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const allowed = new Set<string>();
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "http";
  if (host) {
    const hostOrigin = originOf(`${proto}://${host.split(",")[0].trim()}`);
    if (hostOrigin) allowed.add(hostOrigin);
  }
  const appOrigin = originOf(process.env.APP_URL ?? "");
  if (appOrigin) allowed.add(appOrigin);
  const requestOrigin = originOf(request.url);
  if (requestOrigin) allowed.add(requestOrigin);
  if (!allowed.has(origin)) {
    throw new ApiError(403, "BAD_ORIGIN", "请求来源校验失败");
  }
}

export function requireMethod(request: Request, expected: string) {
  if (request.method.toUpperCase() !== expected) {
    throw new ApiError(405, "METHOD_NOT_ALLOWED", "不支持的请求方法");
  }
}
