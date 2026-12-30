import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/auth-layout";
import { RegisterForm } from "@/components/register-form";
import { getAuthContext } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { sanitizeNextPath } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "注册" };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawNext = typeof params.next === "string" ? params.next : null;
  const safeNext = rawNext ? sanitizeNextPath(rawNext, "") || null : null;
  const auth = await getAuthContext();
  if (auth) redirect(safeNext ?? "/");
  const settings = await getSettings();
  return (
    <AuthLayout
      eyebrow="CREATE YOUR LISTENING ROOM"
      title={settings.registrationEnabled ? "创建你的听众账号。" : "注册暂时没有开放。"}
      subtitle={
        settings.registrationEnabled
          ? "一个账号，收藏喜欢的声景、同步收听进度，并在任何设备上接着听。"
          : "站长目前关闭了新用户注册，你仍然可以登录已有账号或浏览作品。"
      }
      footer={
        <span>
          已有账号？<Link href={safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : "/login"}>直接登录 →</Link>
          　·　<Link href="/works">浏览作品库 →</Link>
        </span>
      }
    >
      {settings.registrationEnabled ? (
        <RegisterForm nextPath={safeNext} />
      ) : (
        <div className="auth-closed">
          <span className="auth-closed-icon">OFF</span>
          <h2>暂时只对已有听众开放</h2>
          <p>如果只是想了解网站，作品库和详情页在不登录时也可以完整浏览。</p>
          <Link href="/login" className="btn btn-accent btn-lg btn-block">
            前往登录
          </Link>
        </div>
      )}
    </AuthLayout>
  );
}
