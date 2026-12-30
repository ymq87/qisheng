import { AudioLines, Headphones, Heart, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function AuthLayout({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <Link href="/" className="brand brand--light auth-brand" aria-label="栖声首页">
          <span className="brand-mark">
            <AudioLines size={22} />
          </span>
          <span className="brand-text">
            <strong>栖声</strong>
            <small>QISHENG</small>
          </span>
        </Link>
        <div className="auth-aside-copy">
          <p className="eyebrow eyebrow--light">A QUIET PLACE FOR YOUR EARS</p>
          <h2 aria-label="把世界，调成你喜欢的音量。">
            <span className="auth-title-line">把世界，</span>
            <span className="auth-title-line">调成你喜欢的音量。</span>
          </h2>
          <p>收藏一段雨声，继续昨晚没听完的故事。你的每一次收听，都会安静地留在这里。</p>
        </div>
        <div className="auth-aside-cards" aria-hidden="true">
          <div className="auth-floating-card auth-floating-card--one">
            <span className="auth-floating-icon">
              <Headphones size={18} />
            </span>
            <div>
              <strong>多音轨连续播放</strong>
              <small>倍速、定时、断点续听</small>
            </div>
          </div>
          <div className="auth-floating-card auth-floating-card--two">
            <span className="auth-floating-icon">
              <Heart size={17} />
            </span>
            <div>
              <strong>把喜欢的声音收进来</strong>
              <small>收藏、收听进度与额度统计</small>
            </div>
          </div>
          <div className="auth-floating-card auth-floating-card--three">
            <span className="auth-floating-icon">
              <ShieldCheck size={17} />
            </span>
            <div>
              <strong>清晰的角色边界</strong>
              <small>作品只由管理员发布</small>
            </div>
          </div>
        </div>
        <p className="auth-aside-foot">栖声 QISHENG · 声音收藏馆</p>
        <div className="auth-orbit auth-orbit--one" />
        <div className="auth-orbit auth-orbit--two" />
      </aside>
      <main className="auth-main">
        <div className="auth-panel">
          <Link href="/" className="auth-back-link">
            ← 返回栖声
          </Link>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
          {children}
          {footer ? <div className="auth-footer">{footer}</div> : null}
          <p className="auth-fineprint">
            登录即代表你同意合理使用本站内容。演示声景仅用于产品展示，请勿上传未经授权的素材。
          </p>
        </div>
      </main>
    </div>
  );
}
