import { Gauge, HardDrive, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { SettingsForm } from "@/components/admin/settings-form";
import { getAdminDashboard } from "@/lib/admin";
import { isEphemeralDatabase, isRenderRuntime, storageDriver } from "@/lib/config";
import { requireAdminPage } from "@/lib/page-auth";
import { getSettings } from "@/lib/settings";
import { formatBytes } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requireAdminPage("/admin/settings");
  const [settings, data] = await Promise.all([getSettings(), getAdminDashboard()]);
  const trafficPercent = Math.min(
    100,
    Math.round((data.monthUsage.bytesReserved / Math.max(1, settings.monthlyTrafficGB * 1024 ** 3)) * 100),
  );
  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">QUOTA & ACCESS POLICY</p>
          <h2>额度与访问策略</h2>
          <p>这些设置用于保护 Render 免费实例与 Filebase 免费额度。修改后立即生效，并会覆盖环境变量里的默认值。</p>
        </div>
        <Link href="/admin" className="btn btn-outline">
          返回概览
        </Link>
      </div>

      <div className="settings-overview">
        <div className="settings-overview-card">
          <span className="admin-stat-icon">
            <Gauge size={20} />
          </span>
          <div>
            <span>本月流量预留进度</span>
            <strong>
              {formatBytes(data.monthUsage.bytesReserved)} / {settings.monthlyTrafficGB} GB
            </strong>
            <div className="admin-progress admin-progress--accent">
              <span style={{ width: `${trafficPercent}%` }} />
            </div>
          </div>
        </div>
        <div className="settings-overview-card">
          <span className="admin-stat-icon admin-stat-icon--blue">
            <HardDrive size={20} />
          </span>
          <div>
            <span>当前运行方式</span>
            <strong>
              {isEphemeralDatabase() ? "本地 SQLite（演示 / 开发）" : "Turso 远程 libSQL"} ·{" "}
              {storageDriver() === "s3" ? "Filebase S3" : "本地磁盘"}
            </strong>
          </div>
        </div>
      </div>

      {isRenderRuntime() && (isEphemeralDatabase() || storageDriver() !== "s3") ? (
        <div className="admin-warning">
          <ShieldAlert size={19} />
          <span>检测到 Render 免费实例仍在使用本地持久化方案，休眠或重新部署后数据可能丢失。请按项目 README 的部署章节配置 Turso 与 Filebase。</span>
        </div>
      ) : null}

      <SettingsForm initialSettings={settings} />

      <section className="admin-card admin-settings-notes">
        <p className="eyebrow">HOW GUARDRAILS WORK</p>
        <h3>限流与防滥用机制说明</h3>
        <div className="admin-settings-note-grid">
          <div>
            <strong>账号级配额</strong>
            <p>开始播放前，按音轨标注时长预留当日分钟数，按文件大小预留全站月度字节预算；额度不足时拒绝签发播放地址。</p>
          </div>
          <div>
            <strong>签名直连</strong>
            <p>Filebase 音频由浏览器用限时签名 URL 直连，不经过 Render 转发，避免免费实例的 CPU 与流量被音频穿透。</p>
          </div>
          <div>
            <strong>会话与并发</strong>
            <p>每次播放签发独立会话；退出、切歌或删除用户时回收会话。管理员可在用户页暂停异常账号，立即注销其登录状态。</p>
          </div>
          <div>
            <strong>请求限流</strong>
            <p>登录、注册、播放、进度同步、上传和后台接口都有独立频率限制；全站代理层还设有按 IP 的分钟 / 小时上限。</p>
          </div>
        </div>
        <p className="admin-settings-footnote">
          说明：限流计数保存在单个 Node 进程内存中，Render 免费实例为单实例，冷启动或重启后会重置；账号配额、月度预算与会话则持久化在 Turso 数据库。更多边界见 README 的“免费额度与安全边界”。
        </p>
      </section>
    </div>
  );
}
