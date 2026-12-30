"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/toast-provider";

export function DeleteWorkButton({
  workId,
  workTitle,
  compact = false,
}: {
  workId: string;
  workTitle: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  const handleDelete = async () => {
    if (pending) return;
    const confirmed = window.confirm(
      `确定删除《${workTitle}》吗？\n\n作品的所有音轨、封面文件、收藏与收听进度会一起删除，此操作不可撤销。`,
    );
    if (!confirmed) return;
    setPending(true);
    try {
      const response = await fetch(`/api/admin/works/${workId}`, { method: "DELETE" });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        toast(data?.error?.message ?? "删除失败，请稍后再试", "error");
        return;
      }
      toast(`《${workTitle}》已删除`, "success");
      if (!compact) router.push("/admin/works");
      router.refresh();
    } catch {
      toast("网络异常，删除没有完成", "error");
    } finally {
      setPending(false);
    }
  };
  return (
    <button type="button" className={compact ? "admin-row-danger" : "btn btn-danger"} onClick={handleDelete} disabled={pending}>
      {pending ? <LoaderCircle size={15} className="spin" /> : <Trash2 size={15} />}
      {pending ? "删除中…" : "删除"}
    </button>
  );
}
