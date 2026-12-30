"use client";

import { CircleAlert, KeyRound, LoaderCircle, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useToast } from "./toast-provider";

export function ProfileForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [displayName, setDisplayName] = useState(initialName);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        setError(data?.error?.message ?? "保存失败，请稍后再试");
        return;
      }
      toast("昵称已更新", "success");
      router.refresh();
    } catch {
      setError("网络异常，请稍后再试");
    } finally {
      setPending(false);
    }
  };

  return (
    <form className="account-form" onSubmit={handleSubmit}>
      <div className="panel-heading panel-heading--compact">
        <div>
          <p className="eyebrow">PROFILE</p>
          <h2>基本资料</h2>
        </div>
      </div>
      {error ? (
        <div className="form-error" role="alert">
          <CircleAlert size={17} />
          <span>{error}</span>
        </div>
      ) : null}
      <label className="field">
        <span className="field-label">显示昵称</span>
        <input
          className="field-input"
          type="text"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          minLength={2}
          maxLength={24}
          required
          disabled={pending}
        />
        <span className="field-hint">2–24 个字符，会显示在侧栏和后台用户列表中。</span>
      </label>
      <div className="form-actions">
        <button type="submit" className="btn btn-dark" disabled={pending || displayName.trim() === initialName}>
          {pending ? <LoaderCircle size={17} className="spin" /> : <Save size={17} />}
          {pending ? "保存中…" : "保存昵称"}
        </button>
      </div>
    </form>
  );
}

export function PasswordForm() {
  const { toast } = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setError("");
    if (newPassword !== confirmPassword) {
      setError("两次输入的新密码不一致");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        setError(data?.error?.message ?? "密码修改失败，请稍后再试");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast("密码已更新，其他设备上的登录已退出", "success");
    } catch {
      setError("网络异常，请稍后再试");
    } finally {
      setPending(false);
    }
  };

  return (
    <form className="account-form" onSubmit={handleSubmit}>
      <div className="panel-heading panel-heading--compact">
        <div>
          <p className="eyebrow">SECURITY</p>
          <h2>修改密码</h2>
        </div>
      </div>
      {error ? (
        <div className="form-error" role="alert">
          <CircleAlert size={17} />
          <span>{error}</span>
        </div>
      ) : null}
      <label className="field">
        <span className="field-label">当前密码</span>
        <input
          className="field-input"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          required
          disabled={pending}
        />
      </label>
      <div className="field-grid-2">
        <label className="field">
          <span className="field-label">新密码</span>
          <input
            className="field-input"
            type="password"
            autoComplete="new-password"
            placeholder="至少 10 位，含字母和数字"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            minLength={10}
            required
            disabled={pending}
          />
        </label>
        <label className="field">
          <span className="field-label">确认新密码</span>
          <input
            className="field-input"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            minLength={10}
            required
            disabled={pending}
          />
        </label>
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-outline" disabled={pending}>
          {pending ? <LoaderCircle size={17} className="spin" /> : <KeyRound size={17} />}
          {pending ? "正在更新…" : "更新密码"}
        </button>
      </div>
    </form>
  );
}
