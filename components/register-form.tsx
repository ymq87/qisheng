"use client";

import { CircleAlert, Eye, EyeOff, LoaderCircle, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { sanitizeNextPath } from "@/lib/utils";
import { useToast } from "./toast-provider";

export function RegisterForm({ nextPath }: { nextPath: string | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setError("");
    if (password !== confirmPassword) {
      setError("两次输入的密码不一致");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, email, password, confirmPassword }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        setError(data?.error?.message ?? "注册失败，请稍后再试");
        setPending(false);
        return;
      }
      toast("账号创建成功，欢迎来到栖声", "success");
      router.push(nextPath ? sanitizeNextPath(nextPath, "/") : "/");
      router.refresh();
    } catch {
      setError("网络异常，请检查连接后再试");
      setPending(false);
    }
  };

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      {error ? (
        <div className="form-error" role="alert">
          <CircleAlert size={17} />
          <span>{error}</span>
        </div>
      ) : null}
      <label className="field">
        <span className="field-label">昵称</span>
        <input
          className="field-input"
          type="text"
          name="displayName"
          autoComplete="nickname"
          placeholder="想让我怎么称呼你"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          minLength={2}
          maxLength={24}
          required
          disabled={pending}
        />
      </label>
      <label className="field">
        <span className="field-label">邮箱</span>
        <input
          className="field-input"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          disabled={pending}
        />
      </label>
      <div className="field-grid-2">
        <label className="field">
          <span className="field-label">密码</span>
          <span className="password-wrap">
            <input
              className="field-input"
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="new-password"
              placeholder="至少 10 位"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={10}
              required
              disabled={pending}
            />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "隐藏密码" : "显示密码"}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>
        <label className="field">
          <span className="field-label">确认密码</span>
          <input
            className="field-input"
            type={showPassword ? "text" : "password"}
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="再输入一次"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            minLength={10}
            required
            disabled={pending}
          />
        </label>
      </div>
      <p className="field-hint">10–128 位，同时包含字母和数字。普通账号可以收藏、收听和记录进度，不能发布作品。</p>
      <button type="submit" className="btn btn-accent btn-block btn-lg" disabled={pending}>
        {pending ? <LoaderCircle size={18} className="spin" /> : <UserPlus size={18} />}
        {pending ? "正在创建账号…" : "创建听众账号"}
      </button>
      <p className="auth-switch">
        已经有账号了？{" "}
        <Link href={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login"}>
          直接登录
        </Link>
      </p>
    </form>
  );
}
