"use client";

import { CircleAlert, Eye, EyeOff, LoaderCircle, LogIn } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { sanitizeNextPath } from "@/lib/utils";
import { useToast } from "./toast-provider";

export function LoginForm({
  nextPath,
  registerEnabled,
}: {
  nextPath: string | null;
  registerEnabled: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        setError(data?.error?.message ?? "登录失败，请稍后再试");
        setPending(false);
        return;
      }
      const fallback = data.redirect === "/admin" ? "/admin" : "/";
      const destination = nextPath ? sanitizeNextPath(nextPath, fallback) : fallback;
      toast(`欢迎回来，${data.user?.displayName ?? "听众"}`, "success");
      router.push(destination);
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
      <label className="field">
        <span className="field-label">密码</span>
        <span className="password-wrap">
          <input
            className="field-input"
            type={showPassword ? "text" : "password"}
            name="password"
            autoComplete="current-password"
            placeholder="输入你的密码"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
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
      <button type="submit" className="btn btn-accent btn-block btn-lg" disabled={pending}>
        {pending ? <LoaderCircle size={18} className="spin" /> : <LogIn size={18} />}
        {pending ? "正在登录…" : "登录栖声"}
      </button>
      <p className="auth-switch">
        {registerEnabled ? (
          <>
            还没有账号？{" "}
            <Link href={nextPath ? `/register?next=${encodeURIComponent(nextPath)}` : "/register"}>
              免费注册
            </Link>
          </>
        ) : (
          <span>站点暂时关闭了新用户注册。</span>
        )}
      </p>
    </form>
  );
}
