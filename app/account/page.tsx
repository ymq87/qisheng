import type { Metadata } from "next";
import { ArrowUpRight, Clock3, Heart, History, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import Link from "next/link";
import { PasswordForm, ProfileForm } from "@/components/account-panels";
import { LogoutButton } from "@/components/logout-button";
import { requireUserPage } from "@/lib/page-auth";
import { getUserAccountSummary } from "@/lib/playback";
import {
  formatBytes,
  formatDate,
  formatMinutes,
  getInitials,
} from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "个人中心" };

export default async function AccountPage() {
  const auth = await requireUserPage("/account");
  const summary = await getUserAccountSummary(auth.user.id);
  const usedPercent = Math.min(100, Math.round((summary.todaySeconds / Math.max(1, summary.dailyLimitSeconds)) * 100));
  const remainingSeconds = Math.max(0, summary.dailyLimitSeconds - summary.todaySeconds);
  const globalPercent = Math.min(
    100,
    Math.round((summary.globalMonthBytes / Math.max(1, summary.settings.monthlyTrafficGB * 1024 * 1024 * 1024)) * 100),
  );
  return (
    <div className="account-page">
      <section className="account-hero">
        <div className="account-identity">
          <span className="account-avatar">{getInitials(summary.user.displayName)}</span>
          <div>
            <p className="eyebrow eyebrow--light">MY LISTENING ROOM</p>
            <h1>{summary.user.displayName}</h1>
            <p className="account-email">{summary.user.email}</p>
            <div className="account-tags">
              <span className="account-role-pill">
                {summary.user.role === "admin" ? (
                  <>
                    <ShieldCheck size={14} /> 站长 · 管理员
                  </>
                ) : (
                  <>
                    <UserRound size={14} /> 普通听众
                  </>
                )}
              </span>
              <span className="account-since">加入于 {formatDate(summary.user.createdAt)}</span>
            </div>
          </div>
        </div>
        <div className="account-hero-actions">
          {summary.user.role === "admin" ? (
            <Link href="/admin" className="btn btn-light btn-sm">
              <ShieldCheck size={16} />
              管理后台
            </Link>
          ) : null}
          <LogoutButton />
        </div>
      </section>

      <div className="account-stats">
        <div className="account-stat-card account-stat-card--wide">
          <div className="account-stat-top">
            <span>
              <Clock3 size={17} />
              今日收听额度
            </span>
            <strong>{formatMinutes(summary.todaySeconds)} / {formatMinutes(summary.dailyLimitSeconds)}</strong>
          </div>
          <div className="quota-bar">
            <span style={{ width: `${usedPercent}%` }} />
          </div>
          <div className="account-stat-foot">
            <span>按音轨总时长预先计入额度，每日 00:00（北京时间）重置。</span>
            <strong>今日还可听 {formatMinutes(remainingSeconds)}</strong>
          </div>
        </div>
        <Link href="/favorites" className="account-stat-card account-stat-card--link">
          <Heart size={20} />
          <strong>{summary.favoriteCount}</strong>
          <span>已收藏作品</span>
        </Link>
        <Link href="/history" className="account-stat-card account-stat-card--link">
          <History size={20} />
          <strong>{summary.historyCount}</strong>
          <span>条收听记录</span>
        </Link>
      </div>

      <div className="account-layout">
        <div className="account-main">
          <ProfileForm initialName={summary.user.displayName} />
          <PasswordForm />
        </div>
        <aside className="account-aside">
          <section className="account-side-card">
            <div className="account-side-head">
              <span className="account-side-icon">
                <Sparkles size={18} />
              </span>
              <div>
                <p className="eyebrow">USAGE & RULES</p>
                <h2>权益与边界</h2>
              </div>
            </div>
            <ul className="account-rules">
              <li>所有登录用户都可以收藏作品、保存进度与续听；同一时间最多可开启 {summary.settings.maxConcurrentStreams} 个音轨会话。</li>
              <li>普通账号不能访问管理后台，也不能创建、修改或发布作品。这是服务端的权限边界。</li>
              <li>为保护免费额度，账号级每日额度和站点月度流量预算同时生效；超额时会提示稍后再试。</li>
            </ul>
            <div className="account-global-usage">
              <div>
                <span>站点本月已预留流量</span>
                <strong>{formatBytes(summary.globalMonthBytes)} / {summary.settings.monthlyTrafficGB} GB</strong>
              </div>
              <div className="quota-bar quota-bar--muted">
                <span style={{ width: `${globalPercent}%` }} />
              </div>
              <small>预算是保守上限；实际预留按音轨文件大小计算。</small>
            </div>
          </section>
          <section className="account-side-card account-side-card--dark">
            <p className="eyebrow eyebrow--light">A SMALL REMINDER</p>
            <h2>听见声音，也照顾好自己。</h2>
            <p>把音量留在舒服的位置，睡前一小时设个定时。听累了就摘下一只耳机，窗外也有声音。</p>
            <Link href="/works" className="account-side-link">
              回到作品库
              <ArrowUpRight size={16} />
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
