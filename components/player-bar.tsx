"use client";

import {
  Check,
  Gauge,
  ListMusic,
  LoaderCircle,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { usePlayer } from "./player-provider";
import { cx, formatDuration, formatLongDuration, formatMinutes } from "@/lib/utils";

const RATES = [0.75, 1, 1.25, 1.5, 2];
const TIMER_OPTIONS = [
  { label: "关闭定时", value: null },
  { label: "15 分钟后暂停", value: 15 },
  { label: "30 分钟后暂停", value: 30 },
  { label: "60 分钟后暂停", value: 60 },
] as const;

export function PlayerBar() {
  const player = usePlayer();
  const [queueOpen, setQueueOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const {
    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    volume,
    muted,
    playbackRate,
    repeatMode,
    shuffle,
    sleepEndsAt,
    quota,
    playQueue,
    toggle,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    setPlaybackRate,
    cycleRepeat,
    toggleShuffle,
    setSleepTimer,
  } = player;

  useEffect(() => {
    if (!queueOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [queueOpen]);

  if (!currentTrack) return null;

  const safeDuration = Math.max(1, duration);
  const progressPercent = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));
  const volumePercent = muted ? 0 : Math.round(volume * 100);
  const remainingTimerMinutes = sleepEndsAt
    ? Math.max(0, Math.ceil((sleepEndsAt - Date.now()) / 60_000))
    : null;
  const closeMenus = () => {
    setRateOpen(false);
    setTimerOpen(false);
  };

  return (
    <>
      {(rateOpen || timerOpen) && (
        <button
          type="button"
          className="player-dismiss"
          aria-label="关闭播放器浮层"
          onClick={closeMenus}
        />
      )}
      <section className="player-bar" aria-label="正在播放">
        <div className="player-mobile-progress">
          <input
            type="range"
            min={0}
            max={safeDuration}
            step={1}
            value={Math.min(currentTime, safeDuration)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="播放进度"
            style={{ "--range-progress": `${progressPercent}%` } as CSSProperties}
          />
        </div>

        <div className="player-track">
          {currentTrack.coverUrl ? (
            <img src={currentTrack.coverUrl} alt="" className="player-cover" />
          ) : (
            <div className="player-cover player-cover--empty" />
          )}
          <div className="player-track-text">
            <Link href={`/works/${currentTrack.workId}`} className="player-track-title">
              {currentTrack.trackTitle}
            </Link>
            <p className="player-track-sub">
              <span>{currentTrack.workTitle}</span>
              <span className="player-dot">·</span>
              <span>{currentTrack.circle}</span>
            </p>
            {quota ? (
              <p className="player-quota-hint" title="今日收听额度按音轨总时长预留">
                今日剩余 {formatMinutes(quota.remainingSeconds)}
              </p>
            ) : null}
          </div>
          {isPlaying ? (
            <span className="player-eq" aria-label="正在播放">
              <i />
              <i />
              <i />
            </span>
          ) : null}
        </div>

        <div className="player-center">
          <div className="player-controls">
            <button
              type="button"
              className={cx("player-icon-btn", "player-desktop-only", shuffle && "is-active")}
              onClick={toggleShuffle}
              aria-label={shuffle ? "关闭随机播放" : "开启随机播放"}
              aria-pressed={shuffle}
              title="随机播放"
            >
              <Shuffle size={17} />
            </button>
            <button type="button" className="player-icon-btn" onClick={prev} aria-label="上一首" title="上一首">
              <SkipBack size={20} fill="currentColor" />
            </button>
            <button
              type="button"
              className="player-play-btn"
              onClick={toggle}
              aria-label={isLoading ? "正在加载" : isPlaying ? "暂停" : "播放"}
              title={isPlaying ? "暂停" : "播放"}
            >
              {isLoading ? (
                <LoaderCircle size={22} className="spin" />
              ) : isPlaying ? (
                <Pause size={22} fill="currentColor" />
              ) : (
                <Play size={22} fill="currentColor" className="player-play-glyph" />
              )}
            </button>
            <button type="button" className="player-icon-btn" onClick={next} aria-label="下一首" title="下一首">
              <SkipForward size={20} fill="currentColor" />
            </button>
            <button
              type="button"
              className={cx(
                "player-icon-btn",
                "player-desktop-only",
                repeatMode !== "off" && "is-active",
              )}
              onClick={cycleRepeat}
              aria-label={
                repeatMode === "off" ? "开启列表循环" : repeatMode === "all" ? "切换为单曲循环" : "关闭循环"
              }
              title={repeatMode === "off" ? "列表循环" : repeatMode === "all" ? "列表循环" : "单曲循环"}
            >
              <Repeat size={17} />
              {repeatMode === "one" ? <span className="player-mini-badge">1</span> : null}
            </button>
          </div>
          <div className="player-timeline">
            <span>{formatDuration(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={safeDuration}
              step={1}
              value={Math.min(currentTime, safeDuration)}
              onChange={(event) => seek(Number(event.target.value))}
              aria-label="播放进度"
              style={{ "--range-progress": `${progressPercent}%` } as CSSProperties}
            />
            <span>{formatDuration(duration)}</span>
          </div>
        </div>

        <div className="player-extras">
          <button
            type="button"
            className={cx("player-icon-btn", "player-desktop-only", playbackRate !== 1 && "is-active")}
            onClick={() => {
              setRateOpen((open) => !open);
              setTimerOpen(false);
            }}
            aria-label="播放速度"
            aria-expanded={rateOpen}
            title="播放速度"
          >
            <Gauge size={18} />
            <span className="player-small-label">{playbackRate}x</span>
          </button>
          <button
            type="button"
            className={cx("player-icon-btn", "player-desktop-only", Boolean(sleepEndsAt) && "is-active")}
            onClick={() => {
              setTimerOpen((open) => !open);
              setRateOpen(false);
            }}
            aria-label="睡眠定时"
            aria-expanded={timerOpen}
            title="睡眠定时"
          >
            <Timer size={18} />
            {sleepEndsAt ? <span className="player-active-dot" /> : null}
          </button>
          <div className="player-volume player-desktop-only">
            <button
              type="button"
              className="player-icon-btn"
              onClick={toggleMute}
              aria-label={muted ? "取消静音" : "静音"}
              title={muted ? "取消静音" : "静音"}
            >
              {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(event) => setVolume(Number(event.target.value))}
              aria-label="音量"
              style={{ "--range-progress": `${volumePercent}%` } as CSSProperties}
            />
          </div>
          <span className="player-divider player-desktop-only" />
          <button
            type="button"
            className={cx("player-icon-btn", queueOpen && "is-active")}
            onClick={() => {
              setQueueOpen(true);
              closeMenus();
            }}
            aria-label={`打开播放队列，共 ${queue.length} 首`}
            title="播放队列"
          >
            <ListMusic size={20} />
            <span className="player-queue-count">{queue.length}</span>
          </button>
        </div>

        {rateOpen ? (
          <div className="player-popover player-popover--rate" role="menu" aria-label="播放速度">
            <p className="player-popover-title">播放速度</p>
            {RATES.map((rate) => (
              <button
                key={rate}
                type="button"
                role="menuitemradio"
                aria-checked={playbackRate === rate}
                className={cx("player-popover-item", playbackRate === rate && "is-active")}
                onClick={() => {
                  setPlaybackRate(rate);
                  setRateOpen(false);
                }}
              >
                <span>{rate === 1 ? "1.0x · 原速" : `${rate}x`}</span>
                {playbackRate === rate ? <Check size={15} /> : null}
              </button>
            ))}
          </div>
        ) : null}

        {timerOpen ? (
          <div className="player-popover player-popover--timer" role="menu" aria-label="睡眠定时">
            <p className="player-popover-title">睡眠定时</p>
            {remainingTimerMinutes !== null ? (
              <p className="player-popover-note">定时开启中，约 {remainingTimerMinutes} 分钟后暂停</p>
            ) : (
              <p className="player-popover-note">到点自动暂停，不影响收听额度</p>
            )}
            {TIMER_OPTIONS.map((option) => (
              <button
                key={option.label}
                type="button"
                role="menuitemradio"
                aria-checked={option.value === null ? !sleepEndsAt : false}
                className={cx(
                  "player-popover-item",
                  option.value === null && !sleepEndsAt && "is-active",
                )}
                onClick={() => {
                  setSleepTimer(option.value);
                  setTimerOpen(false);
                }}
              >
                <span>{option.label}</span>
                {option.value === null && !sleepEndsAt ? <Check size={15} /> : null}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {queueOpen ? (
        <div className="queue-layer" role="dialog" aria-modal="true" aria-label="播放队列">
          <button
            type="button"
            className="queue-backdrop"
            aria-label="关闭播放队列"
            onClick={() => setQueueOpen(false)}
          />
          <aside className="queue-drawer">
            <div className="queue-head">
              <div>
                <p className="eyebrow">UP NEXT</p>
                <h2>播放队列</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setQueueOpen(false)}
                aria-label="关闭播放队列"
              >
                <X size={20} />
              </button>
            </div>
            <p className="queue-sub">
              {queue.length} 首音轨 · {formatLongDuration(queue.reduce((sum, item) => sum + item.durationSeconds, 0))}
            </p>
            <div className="queue-list">
              {queue.map((item, index) => {
                const active = currentIndex === index;
                return (
                  <button
                    key={`${item.trackId}-${index}`}
                    type="button"
                    className={cx("queue-item", active && "is-active")}
                    onClick={() => {
                      if (active) {
                        toggle();
                      } else {
                        void playQueue(queue, index, 0);
                      }
                    }}
                  >
                    <span className="queue-index">
                      {active && isPlaying ? (
                        <span className="player-eq player-eq--dark" aria-label="正在播放">
                          <i />
                          <i />
                          <i />
                        </span>
                      ) : (
                        String(index + 1).padStart(2, "0")
                      )}
                    </span>
                    {item.coverUrl ? (
                      <img src={item.coverUrl} alt="" className="queue-cover" />
                    ) : (
                      <span className="queue-cover queue-cover--empty" />
                    )}
                    <span className="queue-text">
                      <strong>{item.trackTitle}</strong>
                      <small>
                        {item.workTitle} · {item.circle}
                      </small>
                    </span>
                    <span className="queue-duration">{formatDuration(item.durationSeconds)}</span>
                    <span className="queue-play-glyph">
                      {active && isPlaying ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}
                    </span>
                  </button>
                );
              })}
            </div>
            {quota ? (
              <div className="queue-foot">
                <span>今日已预订 {formatMinutes(quota.usedSeconds)}</span>
                <span>剩余 {formatMinutes(quota.remainingSeconds)}</span>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </>
  );
}
