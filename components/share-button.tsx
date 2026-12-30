"use client";

import { Share2 } from "lucide-react";
import { useToast } from "./toast-provider";

export function ShareButton() {
  const { toast } = useToast();
  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: document.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast("作品链接已复制", "success");
    } catch (error) {
      if ((error as DOMException)?.name === "AbortError") return;
      try {
        window.prompt("复制作品链接", url);
      } catch {
        toast("当前浏览器不支持自动复制，请从地址栏复制链接", "info");
      }
    }
  };
  return (
    <button type="button" className="btn btn-outline" onClick={handleShare}>
      <Share2 size={18} />
      <span>分享</span>
    </button>
  );
}
