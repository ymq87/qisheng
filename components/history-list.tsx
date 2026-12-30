"use client";

import { Clock3, LoaderCircle, Pause, Play } from "lucide-react";
import type { HistoryItem } from "@/lib/playback";
import { cx, formatDuration, relativeTime } from "@/lib/utils";
import { usePlayer } from "./player-provider";
import type { QueueTrack } from "./player-queue";

export function HistoryList({ items }: { items: HistoryItem[] }) {
  const player = usePlayer();
  const currentId = player.currentTrack?.trackId ?? null;
  return (
    <div className="history-list">
      {items.map((item, index) => {
        const active = currentId === item.trackId;
        const loading = active && player.isLoading;
        const playing = active && player.isPlaying;
        const percent = Math.max(0, Math.min(100, (item.positionSeconds / Math.max(1, item.durationSeconds)) * 100));
        const completed = item.positionSeconds >= item.durationSeconds - 1;
        const queueItem: QueueTrack = {
          trackId: item.trackId,
          trackTitle: item.trackTitle,
          durationSeconds: item.durationSeconds,
          trackNumber: item.trackNumber,
          workId: item.workId,
          workTitle: item.workTitle,
          circle: item.circle,
          coverUrl: item.coverUrl,
          resumeAt: completed ? 0 : item.positionSeconds,
        };
        return (
          <button
            key={`${item.trackId}-${index}`}
            type="button"
            className={cx("history-row", active && "is-active")}
            onClick={() => {
              if (active) player.toggle();
              else void player.playQueue([queueItem], 0);
            }}
            aria-label={`${active && playing ? "暂停" : "继续收听"} ${item.trackTitle}`}
          >
            <span className="history-cover-wrap">
              {item.coverUrl ? <img src={item.coverUrl} alt="" className="history-cover" /> : <span className="history-cover" />}
              <span className="history-play-state">
                {loading ? <LoaderCircle size={18} className="spin" /> : playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
              </span>
            </span>
            <span className="history-body">
              <span className="history-topline">
                <strong>{item.trackTitle}</strong>
                <small>
                  <Clock3 size={13} />
                  {relativeTime(item.updatedAt)}
                </small>
              </span>
              <span className="history-work">
                {item.workTitle} · {item.circle}
              </span>
              <span className="history-progress">
                <span className="history-progress-track">
                  <i style={{ width: `${completed ? 100 : percent}%` }} />
                </span>
                <span className="history-progress-label">
                  {completed ? "已听完" : `已听 ${formatDuration(item.positionSeconds)} / ${formatDuration(item.durationSeconds)}`}
                </span>
              </span>
            </span>
            <span className="history-cta">{playing ? "暂停" : completed ? "重听" : "继续"}</span>
          </button>
        );
      })}
    </div>
  );
}
