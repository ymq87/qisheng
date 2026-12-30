"use client";

import { Heart } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "./auth-context";
import { useToast } from "./toast-provider";
import { cx } from "@/lib/utils";

export function FavoriteButton({
  workId,
  initialFavorited,
  initialCount = 0,
  variant = "overlay",
  refreshOnChange = true,
}: {
  workId: string;
  initialFavorited: boolean;
  initialCount?: number;
  variant?: "overlay" | "button";
  refreshOnChange?: boolean;
}) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const [favorited, setFavorited] = useState(initialFavorited);
  const [count, setCount] = useState(initialCount);
  const [pending, setPending] = useState(false);

  const handleClick = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (pending) return;
    if (!auth) {
      toast("登录后就可以收藏喜欢的作品", "info");
      router.push(`/login?next=${encodeURIComponent(pathname || "/")}`);
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workId }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        if (response.status === 401) {
          toast("登录状态已失效，请重新登录", "info");
          router.push(`/login?next=${encodeURIComponent(pathname || "/")}`);
        } else {
          toast(data?.error?.message ?? "收藏操作失败，请稍后再试", "error");
        }
        return;
      }
      setFavorited(Boolean(data.favorited));
      setCount(Number(data.count) || 0);
      if (refreshOnChange) router.refresh();
    } catch {
      toast("网络异常，收藏没有保存，请稍后再试", "error");
    } finally {
      setPending(false);
    }
  };

  if (variant === "button") {
    return (
      <button
        type="button"
        className={cx("btn btn-outline favorite-button", favorited && "is-favorited")}
        onClick={handleClick}
        aria-pressed={favorited}
        disabled={pending}
      >
        <Heart size={18} fill={favorited ? "currentColor" : "none"} />
        <span>{favorited ? "已收藏" : "收藏"}</span>
        <span className="favorite-button-count">{count}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={cx("card-favorite", favorited && "is-active")}
      onClick={handleClick}
      aria-label={favorited ? `取消收藏 ${workId}` : `收藏作品 ${workId}`}
      aria-pressed={favorited}
      disabled={pending}
    >
      <Heart size={18} fill={favorited ? "currentColor" : "none"} />
    </button>
  );
}
