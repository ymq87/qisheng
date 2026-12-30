"use client";

import { ArrowLeft, LoaderCircle, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "./toast-provider";

export function AgeGate({
  title,
  creator,
  coverUrl,
  workId,
}: {
  title: string;
  creator: string;
  coverUrl: string | null;
  workId: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);

  const confirm = async () => {
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch("/api/age-consent", { method: "POST" });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) throw new Error("failed");
      toast("已确认年龄，正在进入作品", "success");
      router.refresh();
    } catch {
      toast("确认失败，请稍后再试", "error");
      setPending(false);
    }
  };

  return (
    <div className="age-gate-layer" role="dialog" aria-modal="true" aria-labelledby="age-gate-title">
      {coverUrl ? <img src={coverUrl} alt="" className="age-gate-bg" /> : <div className="age-gate-bg" />}
      <div className="age-gate-shade" />
      <div className="age-gate-card">
        <span className="age-gate-icon">
          <ShieldAlert size={30} />
        </span>
        <p className="eyebrow">ADULT CONTENT · 18+</p>
        <h1 id="age-gate-title">这个作品仅向成年人开放</h1>
        <p className="age-gate-work">
          《{title}》<span>{creator}</span>
        </p>
        <p className="age-gate-copy">
          作品被站长标记为成人向内容。如果你未满 18 岁，或所在地区不允许浏览此类内容，请离开本页。确认后本站会在当前设备记住你的选择。
        </p>
        <div className="age-gate-actions">
          <button type="button" className="btn btn-accent btn-lg" onClick={confirm} disabled={pending}>
            {pending ? <LoaderCircle size={18} className="spin" /> : null}
            {pending ? "正在确认…" : "我已满 18 岁，进入作品"}
          </button>
          <button type="button" className="btn btn-light-outline btn-lg" onClick={() => router.push("/")}>
            <ArrowLeft size={18} />
            离开，返回首页
          </button>
        </div>
        <p className="age-gate-id">作品编号 {workId}</p>
      </div>
    </div>
  );
}
