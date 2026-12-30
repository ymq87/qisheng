"use client";

import { CircleAlert, LoaderCircle, Save, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useToast } from "@/components/toast-provider";
import type { AppSettings } from "@/lib/settings";
import { cx } from "@/lib/utils";

export function SettingsForm({ initialSettings }: { initialSettings: AppSettings }) {
  const router = useRouter();
  const { toast } = useToast();
  const [daily, setDaily] = useState(initialSettings.dailyListeningMinutes);
  const [concurrent, setConcurrent] = useState(initialSettings.maxConcurrentStreams);
  const [traffic, setTraffic] = useState(initialSettings.monthlyTrafficGB);
  const [registrationEnabled, setRegistrationEnabled] = useState(initialSettings.registrationEnabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const dailyMb = Math.round(((daily * 60 * 128) / 8 / 1024) * 10) / 10;
  const dirty =
    daily !== initialSettings.dailyListeningMinutes ||
    concurrent !== initialSettings.maxConcurrentStreams ||
    traffic !== initialSettings.monthlyTrafficGB ||
    registrationEnabled !== initialSettings.registrationEnabled;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dailyListeningMinutes: Number(daily),
          maxConcurrentStreams: Number(concurrent),
          monthlyTrafficGB: Number(traffic),
          registrationEnabled,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        setError(data?.error?.message ?? "保存失败，请稍后再试");
        return;
      }
      toast("额度与访问策略已保存，立即生效", "success");
      router.refresh();
    } catch {
      setError("网络异常，设置没有保存");
    } finally {
      setPending(false);
    }
  };

  return (
    <form className="admin-card settings-form" onSubmit={handleSubmit}>
      {error ? (
        <div className="form-error" role="alert">
          <CircleAlert size={17} />
          <span>{error}</span>
        </div>
      ) : null}
      <div className="settings-grid">
        <label className="field">
          <span className="field-label">每位用户每日收听额度（分钟）</span>
          <input
            className="field-input"
            type="number"
            min={5}
            max={720}
            step={1}
            value={daily}
            onChange={(event) => setDaily(Number(event.target.value))}
            disabled={pending}
            required
          />
          <span className="field-hint">
            按音轨标注的总时长在开始播放前预留，次日 00:00（北京时间）重置。当前约 {dailyMb} MB / 天（按 128 kbps 估算）。
          </span>
        </label>
        <label className="field">
          <span className="field-label">同时播放会话上限</span>
          <select
            className="field-input"
            value={concurrent}
            onChange={(event) => setConcurrent(Number(event.target.value))}
            disabled={pending}
          >
            {[1, 2, 3, 4].map((value) => (
              <option key={value} value={value}>
                {value} 个会话
              </option>
            ))}
          </select>
          <span className="field-hint">
            同一账号在多台设备或标签页上同时开启的音轨数。切歌时播放器会主动释放旧会话，不会占用名额。
          </span>
        </label>
        <label className="field">
          <span className="field-label">站点每月流量预算（GB）</span>
          <input
            className="field-input"
            type="number"
            min={0.5}
            max={100}
            step={0.5}
            value={traffic}
            onChange={(event) => setTraffic(Number(event.target.value))}
            disabled={pending}
            required
          />
          <span className="field-hint">
            Filebase 免费层含 10 GB / 计费周期，超额后下载被拦截。建议预算留在 7–8.5 GB 以内作为余量；预算用完会停止签发新的播放链接。
          </span>
        </label>
        <div className="field">
          <span className="field-label">新用户注册</span>
          <button
            type="button"
            className={cx("toggle-switch-row", registrationEnabled && "is-on")}
            onClick={() => setRegistrationEnabled((value) => !value)}
            role="switch"
            aria-checked={registrationEnabled}
            disabled={pending}
          >
            <span className="toggle-track">
              <i />
            </span>
            <span>
              <strong>{registrationEnabled ? "开放注册" : "关闭注册"}</strong>
              <small>
                {registrationEnabled
                  ? "新访客可以创建普通听众账号，不能发布作品。"
                  : "已有用户仍可登录；注册接口会拒绝新账号创建。"}
              </small>
            </span>
          </button>
        </div>
      </div>
      <div className="settings-note">
        <ShieldCheck size={18} />
        <p>
          以上设置对普通用户和管理员账号统一生效，且只影响之后新开始的播放会话，不会中断正在播放的音频。站点月度流量预算对所有人生效。
        </p>
      </div>
      <div className="form-actions settings-actions">
        <button type="submit" className="btn btn-accent" disabled={pending || !dirty}>
          {pending ? <LoaderCircle size={17} className="spin" /> : <Save size={17} />}
          {pending ? "保存中…" : dirty ? "保存设置" : "设置已是最新"}
        </button>
      </div>
    </form>
  );
}
