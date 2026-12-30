"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePlayer } from "./player-provider";
import { useToast } from "./toast-provider";

export function LogoutButton() {
  const router = useRouter();
  const player = usePlayer();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  const handleLogout = async () => {
    if (pending) return;
    setPending(true);
    try {
      await player.stop();
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // 即使网络报错，也跳到首页让用户重新确认登录状态。
    }
    toast("已安全退出登录", "success");
    router.push("/");
    router.refresh();
    setPending(false);
  };
  return (
    <button type="button" className="btn btn-outline" onClick={handleLogout} disabled={pending}>
      <LogOut size={17} />
      {pending ? "正在退出…" : "退出登录"}
    </button>
  );
}
