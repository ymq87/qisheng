"use client";

import { AudioLines, ChevronRight, FolderOpen, LoaderCircle, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { usePlayer } from "./player-provider";
import type { QueueTrack } from "./player-queue";
import { cx, formatDuration } from "@/lib/utils";

export function PlayAllButton({ queue, label = "播放全部" }: { queue: QueueTrack[]; label?: string }) {
  const player = usePlayer();
  if (queue.length === 0) return null;
  return (
    <button
      type="button"
      className="btn btn-accent btn-lg play-all-button"
      onClick={() => void player.playQueue(queue, 0)}
      disabled={player.isLoading}
    >
      {player.isLoading ? <LoaderCircle size={20} className="spin" /> : <Play size={20} fill="currentColor" />}
      <span>{label}</span>
      <span className="play-all-count">{queue.length} 首</span>
    </button>
  );
}

export function WorkTrackList({ queue, workId }: { queue: QueueTrack[]; workId: string }) {
  const player = usePlayer();
  const currentId = player.currentTrack?.trackId ?? null;
  return (
    <section className="track-browser" aria-label="音轨列表">
      <div className="track-browser-bar">
        <div className="browser-path">
          <FolderOpen size={17} />
          <span>ROOT</span>
          <ChevronRight size={13} />
          <span>AUDIO</span>
          <ChevronRight size={13} />
          <strong>{workId}</strong>
        </div>
        <span className="browser-count">{queue.length} 首音轨</span>
      </div>
      <div className="track-list">
        {queue.map((item, index) => {
          const active = currentId === item.trackId;
          const playing = active && player.isPlaying;
          const loading = active && player.isLoading;
          return (
            <button
              key={item.trackId}
              type="button"
              className={cx("track-row", active && "is-active")}
              onClick={() => {
                if (active) {
                  player.toggle();
                } else {
                  void player.playQueue(queue, index);
                }
              }}
              aria-label={`${active && playing ? "暂停" : "播放"} ${item.trackTitle}`}
              aria-pressed={active && playing}
            >
              <span className="track-number">{String(index + 1).padStart(2, "0")}</span>
              <span className="track-play-icon">
                {loading ? (
                  <LoaderCircle size={19} className="spin" />
                ) : playing ? (
                  <Pause size={18} fill="currentColor" />
                ) : (
                  <Play size={18} fill="currentColor" className="track-play-glyph" />
                )}
              </span>
              <span className="track-info">
                <strong>{item.trackTitle}</strong>
                <small>
                  {active
                    ? playing
                      ? "正在播放"
                      : "已暂停 · 点击继续"
                    : item.resumeAt && item.resumeAt > 0
                      ? `上次听到 ${formatDuration(item.resumeAt)}，点击续听`
                      : "点击播放"}
                </small>
              </span>
              {playing ? (
                <span className="track-eq" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
              ) : null}
              <span className="track-duration">{formatDuration(item.durationSeconds)}</span>
            </button>
          );
        })}
      </div>
      <div className="track-browser-foot">
        <span>
          <AudioLines size={15} />
          建议佩戴耳机收听
        </span>
        <span className="track-key-hints">
          <span>
            <SkipBack size={13} /> / <SkipForward size={13} /> 可在底部播放器中切歌
          </span>
        </span>
      </div>
    </section>
  );
}
