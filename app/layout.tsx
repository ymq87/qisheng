import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { Providers } from "@/components/providers";
import { getCurrentUser, hasAgeConsent } from "@/lib/auth";
import { siteUrl } from "@/lib/config";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "栖声 QISHENG · 把世界调成你喜欢的音量",
    template: "%s · 栖声 QISHENG",
  },
  description:
    "栖声是一个原创声景与音声作品收藏站：雨夜、潮汐、旧书店与山间小站，收藏喜欢的作品，带着进度和睡眠定时慢慢听。",
  applicationName: "栖声 QISHENG",
  keywords: ["栖声", "音声", "声景", "白噪音", "ASMR", "助眠", "环境音"],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#12231d",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  let user = null;
  try {
    user = await getCurrentUser();
  } catch (error) {
    console.error("[layout] 读取当前用户失败", error);
  }
  let ageOk = false;
  try {
    ageOk = await hasAgeConsent();
  } catch {
    ageOk = false;
  }
  let registrationEnabled = true;
  try {
    registrationEnabled = (await getSettings()).registrationEnabled;
  } catch {
    registrationEnabled = process.env.ALLOW_REGISTRATION !== "false";
  }
  void ageOk;
  return (
    <html lang="zh-CN">
      <body>
        <Providers user={user}>
          <AppShell user={user} registrationEnabled={registrationEnabled}>
            {children}
          </AppShell>
        </Providers>
      </body>
    </html>
  );
}
