import type { Metadata } from "next";
import { Clock3 } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { HistoryList } from "@/components/history-list";
import { requireUserPage } from "@/lib/page-auth";
import { getListeningHistory } from "@/lib/playback";
import { formatMinutes } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "最近收听" };

export default async function HistoryPage() {
  const auth = await requireUserPage("/history");
  const items = await getListeningHistory(auth.user.id, 60);
  const totalListened = items.reduce((sum, item) => sum + item.positionSeconds, 0);
  return (
    <div className="collection-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">LISTENING HISTORY</p>
          <h1>最近收听</h1>
          <p className="page-heading-desc">记录你听到哪里。点击任意一条，就能接着上一段声音继续。</p>
        </div>
        <div className="page-heading-badge page-heading-badge--sage">
          <Clock3 size={19} />
          <span>
            <strong>{items.length}</strong>
            条收听记录
          </span>
        </div>
      </header>
      {items.length > 0 ? (
        <>
          <div className="history-summary">
            <span>最近 {items.length} 条记录累计停留约 {formatMinutes(totalListened)}</span>
            <span>进度每 15 秒自动同步一次，暂停或离开页面时也会保存。</span>
          </div>
          <div className="history-panel">
            <div className="history-panel-head">
              <span>音轨与进度</span>
              <span>点击继续</span>
            </div>
            <HistoryList items={items} />
          </div>
        </>
      ) : (
        <EmptyState
          icon={<Clock3 size={32} />}
          title="还没有收听记录"
          description="选一部作品，点开任意音轨，你的进度和最近收听就会出现在这里。"
          action={
            <Link href="/works" className="btn btn-accent">
              去听第一部作品
            </Link>
          }
        />
      )}
    </div>
  );
}
