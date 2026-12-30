import { NextResponse, type NextRequest } from "next/server";
import { consumeRateLimit } from "@/lib/rate-limit";

export function proxy(request: NextRequest) {
  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0]?.trim().slice(0, 80) || "local";
  // Next.js 的 Link 预取由浏览器视口自动触发，不应把正常浏览误判为异常流量。
  // 真正的文档请求与所有 API 请求仍受全局限流保护；API 另有更严格的逐动作限流。
  const isPrefetch = request.headers.get("next-router-prefetch") === "1";
  if (isPrefetch) return NextResponse.next();
  const minute = consumeRateLimit(`site:minute:${ip}`, 600, 60 * 1000);
  const hour = consumeRateLimit(`site:hour:${ip}`, 15000, 60 * 60 * 1000);
  if (!minute.ok || !hour.ok) {
    const retry = Math.max(minute.retryAfterSeconds, hour.retryAfterSeconds);
    const api = request.nextUrl.pathname.startsWith("/api/");
    if (api) {
      return NextResponse.json(
        { ok: false, error: { code: "RATE_LIMITED", message: "访问过于频繁，请稍后再试" } },
        { status: 429, headers: { "Retry-After": String(retry), "Cache-Control": "no-store" } },
      );
    }
    return new NextResponse("访问过于频繁，请稍后再试。", {
      status: 429,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": String(retry) },
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
