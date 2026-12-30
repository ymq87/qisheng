import {
  Activity,
  ArrowRight,
  CircleAlert,
  Cloud,
  Database,
  FolderPlus,
  HardDrive,
  LibraryBig,
  Settings2,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { getAdminDashboard } from "@/lib/admin";
import {
  GB,
  isEphemeralDatabase,
  isRenderRuntime,
  storageDriver,
  storageLimitBytes,
} from "@/lib/config";
import { requireAdminPage } from "@/lib/page-auth";
import { getSettings, monthlyTrafficBytes } from "@/lib/settings";
import { formatBytes, formatDateTime, formatPlayCount, getInitials } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const { user } = await requireAdminPage("/admin");
  const [data, settings] = await Promise.all([getAdminDashboard(), getSettings()]);
  const trafficBudget = monthlyTrafficBytes(settings);
  const trafficPercent = Math.min(100, Math.round((data.monthUsage.bytesReserved / Math.max(1, trafficBudget)) * 100));
  const storagePercent = Math.min(100, Math.round((data.storageBytes / Math.max(1, storageLimitBytes())) * 100));
  const warnings: string[] = [];
  if (isRenderRuntime() && isEphemeralDatabase()) {
    warnings.push("当前正在 Render 上使用本地 SQLite。免费实例休眠、重启或重新部署都会丢失数据，请尽快配置 TURSO_DATABASE_URL 与 TURSO_AUTH_TOKEN。");
  }
  if (isRenderRuntime() && storageDriver() !== "s3") {
    warnings.push("当前存储驱动是本地磁盘，Render 免费实例不会保留上传文件。请在环境变量中设置 STORAGE_DRIVER=s3 与 Filebase 配置。");
  }
  if (storageDriver() === "s3" && (!process.env.FILEBASE_BUCKET || !process.env.FILEBASE_KEY || !process.env.FILEBASE_SECRET)) {
    warnings.push("STORAGE_DRIVER=s3，但 Filebase 的 Bucket / Key / Secret 尚未填写完整，上传与图片签名会失败。");
  }
  if (trafficPercent >= 80) {
    warnings.push(`本月流量预留已使用 ${trafficPercent}%，即将触及站点月度预算；可在“额度与设置”中下调每日额度或检查是否有异常账号。`);
  }

  return (
    <div className="admin-page">
      {warnings.length > 0 ? (
        <div className="admin-warning-stack">
          {warnings.map((warning) => (
            <div key={warning} className="admin-warning">
              <CircleAlert size={19} />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="admin-welcome">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h2>晚上好，{user.displayName}。</h2>
          <p>这是栖声今天的状态。只有管理员可以进入这里，也只有管理员可以发布作品。</p>
        </div>
        <Link href="/admin/works/new" className="btn btn-accent">
          <FolderPlus size={18} />
          新建作品
        </Link>
      </div>

      <div className="admin-stat-grid">
        <div className="admin-stat-card">
          <span className="admin-stat-icon">
            <LibraryBig size={21} />
          </span>
          <span className="admin-stat-label">已发布作品</span>
          <strong>{data.works.published}</strong>
          <small>共 {data.works.total} 部作品，含草稿</small>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-icon admin-stat-icon--sage">
            <UsersRound size={21} />
          </span>
          <span className="admin-stat-label">注册用户</span>
          <strong>{data.users.total}</strong>
          <small>
            {data.users.admins} 位管理员 · {data.users.suspended} 位已暂停
          </small>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-icon admin-stat-icon--gold">
            <Activity size={21} />
          </span>
          <span className="admin-stat-label">馆藏音轨</span>
          <strong>{data.tracks}</strong>
          <small>今日新建播放会话 {data.sessionsToday} 个</small>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-icon admin-stat-icon--blue">
            <HardDrive size={21} />
          </span>
          <span className="admin-stat-label">外部素材占用</span>
          <strong>{formatBytes(data.storageBytes)}</strong>
          <small>
            预算 {formatBytes(storageLimitBytes())} · {storagePercent}%
          </small>
          <div className="admin-mini-progress">
            <span style={{ width: `${storagePercent}%` }} />
          </div>
        </div>
      </div>

      <div className="admin-usage-grid">
        <section className="admin-card admin-usage-card">
          <div className="admin-card-head">
            <div>
              <p className="eyebrow">MONTHLY TRAFFIC BUDGET</p>
              <h3>本月流量预留</h3>
            </div>
            <span className="admin-usage-number">
              {formatBytes(data.monthUsage.bytesReserved)} <small>/ {settings.monthlyTrafficGB} GB</small>
            </span>
          </div>
          <div className="admin-progress admin-progress--accent">
            <span style={{ width: `${trafficPercent}%` }} />
          </div>
          <div className="admin-usage-meta">
            <span>{trafficPercent}% 已使用 · 本月累计 {data.monthUsage.sessionsCount} 个播放会话</span>
            <span>Filebase 免费额度为 10 GB / 计费周期</span>
          </div>
          <p className="admin-card-note">
            每次开始播放一首新音轨，系统会按音频文件大小预留额度；达到月度预算后立即停止签发新播放链接，避免免费流量被异常用户耗尽。
          </p>
        </section>
        <section className="admin-card admin-quota-card">
          <div className="admin-card-head">
            <div>
              <p className="eyebrow">PER-USER GUARDRAILS</p>
              <h3>当前用户限制</h3>
            </div>
            <Link href="/admin/settings" className="admin-card-link">
              <Settings2 size={15} />
              调整
            </Link>
          </div>
          <div className="admin-quota-items">
            <div>
              <span>每日收听额度</span>
              <strong>{settings.dailyListeningMinutes} 分钟</strong>
            </div>
            <div>
              <span>同时播放会话</span>
              <strong>{settings.maxConcurrentStreams} 个</strong>
            </div>
            <div>
              <span>公开注册</span>
              <strong>{settings.registrationEnabled ? "开放" : "已关闭"}</strong>
            </div>
          </div>
        </section>
      </div>

      <div className="admin-dashboard-grid">
        <div className="admin-dashboard-main">
          <section className="admin-card">
            <div className="admin-card-head">
              <div>
                <p className="eyebrow">RECENTLY UPDATED</p>
                <h3>最近编辑的作品</h3>
              </div>
              <Link href="/admin/works" className="admin-card-link">
                全部作品 <ArrowRight size={15} />
              </Link>
            </div>
            {data.recentWorks.length > 0 ? (
              <div className="admin-list">
                {data.recentWorks.map((work) => (
                  <Link key={work.id} href={`/admin/works/${work.id}`} className="admin-list-row">
                    <span className="admin-list-main">
                      <strong>{work.title}</strong>
                      <small>
                        {work.id} · {formatDateTime(work.updatedAt)}
                      </small>
                    </span>
                    <span className={`status-pill status-pill--${work.status}`}>
                      {work.status === "published" ? "已发布" : "草稿"}
                    </span>
                    <ArrowRight size={16} />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="admin-empty-note">还没有作品。点击右上角“新建作品”开始上传。</p>
            )}
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <div>
                <p className="eyebrow">TOP LISTENED</p>
                <h3>收听最多的作品</h3>
              </div>
              <Link href="/works?sort=popular" target="_blank" rel="noreferrer" className="admin-card-link">
                公开排行 <ArrowRight size={15} />
              </Link>
            </div>
            {data.topWorks.length > 0 ? (
              <div className="admin-top-works">
                {data.topWorks.map((work, index) => (
                  <div key={work.id} className="admin-top-work-row">
                    <span className="admin-top-rank">{String(index + 1).padStart(2, "0")}</span>
                    <span className="admin-list-main">
                      <strong>{work.title}</strong>
                      <small>{work.circle}</small>
                    </span>
                    <span className="admin-top-metric">
                      {formatPlayCount(work.playCount)} <small>次收听</small>
                    </span>
                    <span className="admin-top-metric">
                      {formatPlayCount(work.favoriteCount)} <small>次收藏</small>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="admin-empty-note">暂无收听数据。</p>
            )}
          </section>
        </div>

        <aside className="admin-dashboard-aside">
          <section className="admin-card">
            <div className="admin-card-head">
              <div>
                <p className="eyebrow">QUICK ACTIONS</p>
                <h3>常用入口</h3>
              </div>
            </div>
            <div className="admin-quick-links">
              <Link href="/admin/works/new">
                <FolderPlus size={18} />
                <span>
                  <strong>新建并发布作品</strong>
                  <small>填写资料、上传封面和音轨</small>
                </span>
                <ArrowRight size={16} />
              </Link>
              <Link href="/admin/users">
                <UsersRound size={18} />
                <span>
                  <strong>管理用户与角色</strong>
                  <small>查看账号、暂停异常用户</small>
                </span>
                <ArrowRight size={16} />
              </Link>
              <Link href="/admin/settings">
                <Settings2 size={18} />
                <span>
                  <strong>额度与访问策略</strong>
                  <small>每日时长、并发数与月度流量</small>
                </span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </section>

          <section className="admin-card">
            <div className="admin-card-head">
              <div>
                <p className="eyebrow">NEW LISTENERS</p>
                <h3>新加入的听众</h3>
              </div>
              <Link href="/admin/users" className="admin-card-link">
                全部用户 <ArrowRight size={15} />
              </Link>
            </div>
            {data.recentUsers.length > 0 ? (
              <div className="admin-user-mini-list">
                {data.recentUsers.map((item) => (
                  <div key={item.id} className="admin-user-mini">
                    <span className="avatar avatar--small">{getInitials(item.displayName)}</span>
                    <span>
                      <strong>{item.displayName}</strong>
                      <small>{item.email}</small>
                    </span>
                    <span className={`status-pill status-pill--${item.role === "admin" ? "published" : "draft"}`}>
                      {item.role === "admin" ? "管理员" : "听众"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="admin-empty-note">暂无用户。</p>
            )}
          </section>

          <section className="admin-runtime-card">
            <p className="eyebrow eyebrow--light">RUNTIME</p>
            <h3>运行环境</h3>
            <div className="admin-runtime-row">
              <span>
                <Database size={15} /> 数据库
              </span>
              <strong>{isEphemeralDatabase() ? "本地 SQLite（非持久）" : "Turso 远程 libSQL"}</strong>
            </div>
            <div className="admin-runtime-row">
              <span>
                <Cloud size={15} /> 对象存储
              </span>
              <strong>{storageDriver() === "s3" ? "Filebase S3" : "本地磁盘（开发）"}</strong>
            </div>
            <p>Filebase 免费层：5 GB 存储、10 GB 流量 / 计费周期（以账单页面为准）。实时用量请以 Filebase 控制台为准。</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
