import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/auth-layout";
import { LoginForm } from "@/components/login-form";
import { getAuthContext } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { sanitizeNextPath } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "登录" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawNext = typeof params.next === "string" ? params.next : null;
  const safeNext = rawNext ? sanitizeNextPath(rawNext, "") || null : null;
  const auth = await getAuthContext();
  if (auth) {
    redirect(safeNext ?? (auth.user.role === "admin" ? "/admin" : "/"));
  }
  const settings = await getSettings();
  return (
    <AuthLayout
      eyebrow="WELCOME BACK"
      title="欢迎回来，听众。"
      subtitle="登录后继续上次的声景，收藏喜欢的作品，让每次收听都有迹可循。"
      footer={
        <span>
          只想先看看？<Link href="/works">不登录，直接浏览作品库 →</Link>
        </span>
      }
    >
      <LoginForm nextPath={safeNext} registerEnabled={settings.registrationEnabled} />
    </AuthLayout>
  );
}
