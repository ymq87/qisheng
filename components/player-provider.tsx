"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./auth-context";
import type { QueueTrack } from "./player-queue";
import { useToast } from "./toast-provider";

export type RepeatMode = "off" | "all" | "one";
export type PlaybackQuota = {
  limitSeconds: number;
  usedSeconds: number;
  remainingSeconds: number;
  monthlyUsedBytes: number;
  monthlyBudgetBytes: number;
};

type PlayerContextValue = {
  queue: QueueTrack[];
  currentIndex: number | null;
  currentTrack: QueueTrack | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  sleepEndsAt: number | null;
  quota: PlaybackQuota | null;
  playQueue: (tracks: QueueTrack[], startIndex?: number, positionOverride?: number) => Promise<void>;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  setPlaybackRate: (rate: number) => void;
  cycleRepeat: () => void;
  toggleShuffle: () => void;
  setSleepTimer: (minutes: number | null) => void;
  stop: () => Promise<void>;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);
const PREFS_KEY = "qisheng:player-prefs";
const RATES = [0.75, 1, 1.25, 1.5, 2];

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (!context) throw new Error("usePlayer 必须在 PlayerProvider 内使用");
  return context;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [queue, setQueue] = useState<QueueTrack[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolumeState] = useState(0.82);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>("off");
  const [shuffle, setShuffle] = useState(false);
  const [sleepEndsAt, setSleepEndsAt] = useState<number | null>(null);
  const [quota, setQuota] = useState<PlaybackQuota | null>(null);

  const sessionIdRef = useRef<string | null>(null);
  const playSeq = useRef(0);
  const currentTrackRef = useRef<QueueTrack | null>(null);
  const currentTimeRef = useRef(0);
  const queueRef = useRef<QueueTrack[]>([]);
  const currentIndexRef = useRef<number | null>(null);
  const isLoadingRef = useRef(false);
  const repeatRef = useRef<RepeatMode>("off");
  const shuffleRef = useRef(false);
  const rateRef = useRef(1);
  const volumeRef = useRef(0.82);
  const mutedRef = useRef(false);
  const controlsRef = useRef({
    toggle: () => {},
    next: () => {},
    prev: () => {},
    seek: (_seconds: number) => {},
  });

  const currentTrack = currentIndex !== null ? queue[currentIndex] ?? null : null;
  currentTrackRef.current = currentTrack;
  queueRef.current = queue;
  currentIndexRef.current = currentIndex;
  isLoadingRef.current = isLoading;
  repeatRef.current = repeatMode;
  shuffleRef.current = shuffle;
  rateRef.current = playbackRate;
  volumeRef.current = volume;
  mutedRef.current = muted;

  const saveProgress = useCallback(async (trackId: string, positionSeconds: number) => {
    try {
      await fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackId, positionSeconds }),
        keepalive: true,
      });
    } catch {
      // 进度同步失败不打断播放。
    }
  }, []);

  const releaseSession = useCallback(async () => {
    const id = sessionIdRef.current;
    sessionIdRef.current = null;
    if (!id) return;
    try {
      await fetch("/api/playback/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: id }),
        keepalive: true,
      });
    } catch {
      // 释放失败时旧会话会在过期后自动失效。
    }
  }, []);

  const playAt = useCallback(
    async (nextQueue: QueueTrack[], startIndex = 0, positionOverride?: number) => {
      const item = nextQueue[startIndex];
      if (!item) return;
      if (!auth) {
        toast("登录后即可开始收听，注册只需半分钟", "info");
        router.push(`/login?next=${encodeURIComponent(pathname || "/")}`);
        return;
      }
      const requestId = (playSeq.current += 1);
      const previous = currentTrackRef.current;
      if (previous && currentTimeRef.current > 0.5) {
        void saveProgress(previous.trackId, currentTimeRef.current);
      }
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
      setIsPlaying(false);
      setIsLoading(true);
      setQueue(nextQueue);
      setCurrentIndex(startIndex);
      setCurrentTime(0);
      currentTrackRef.current = item;
      currentTimeRef.current = 0;
      await releaseSession();
      if (requestId !== playSeq.current) return;

      try {
        const response = await fetch("/api/playback/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trackId: item.trackId }),
        });
        const data = await response.json().catch(() => null);
        if (requestId !== playSeq.current) {
          if (data?.ok && data.sessionId) {
            void fetch("/api/playback/release", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sessionId: data.sessionId }),
              keepalive: true,
            }).catch(() => undefined);
          }
          return;
        }
        if (!response.ok || !data?.ok) {
          setIsLoading(false);
          setIsPlaying(false);
          const code = data?.error?.code as string | undefined;
          const message = (data?.error?.message as string | undefined) ?? "暂时无法开始播放，请稍后再试";
          if (code === "UNAUTHENTICATED") {
            toast("登录状态已失效，请重新登录后继续收听", "info");
            router.push(`/login?next=${encodeURIComponent(pathname || "/")}`);
          } else {
            toast(message, code === "CONCURRENCY_LIMIT" || code === "DAILY_LIMIT" || code === "MONTHLY_TRAFFIC_LIMIT" ? "info" : "error");
          }
          return;
        }
        sessionIdRef.current = String(data.sessionId);
        setQuota(data.quota ?? null);
        const player = audioRef.current;
        if (!player) {
          setIsLoading(false);
          await releaseSession();
          return;
        }
        player.src = String(data.url);
        player.load();
        const resumeAt = positionOverride ?? item.resumeAt ?? 0;
        const applyStart = () => {
          if (requestId !== playSeq.current) return;
          player.volume = volumeRef.current;
          player.muted = mutedRef.current;
          player.defaultPlaybackRate = rateRef.current;
          player.playbackRate = rateRef.current;
          try {
            if (resumeAt > 0 && resumeAt < item.durationSeconds - 1) {
              player.currentTime = resumeAt;
              setCurrentTime(resumeAt);
              currentTimeRef.current = resumeAt;
            }
          } catch {
            // 某些格式在 metadata 阶段暂不支持精确定位，忽略后从头播放。
          }
          player
            .play()
            .then(() => {
              if (requestId === playSeq.current) setIsLoading(false);
            })
            .catch(() => {
              if (requestId === playSeq.current) {
                setIsLoading(false);
                setIsPlaying(false);
                toast("浏览器未允许自动播放，请点击播放键继续", "info");
              }
            });
        };
        player.addEventListener("loadedmetadata", applyStart, { once: true });
      } catch {
        if (requestId === playSeq.current) {
          setIsLoading(false);
          setIsPlaying(false);
          toast("网络异常，无法连接播放服务，请稍后再试", "error");
        }
      }
    },
    [auth, pathname, releaseSession, router, saveProgress, toast],
  );

  const toggle = useCallback(() => {
    const player = audioRef.current;
    const track = currentTrackRef.current;
    if (!player || !track || isLoadingRef.current) return;
    if (player.paused) {
      if (!player.getAttribute("src") || currentTimeRef.current >= track.durationSeconds - 0.8) {
        void playAt(queueRef.current, currentIndexRef.current ?? 0, 0);
        return;
      }
      player.play().catch(() => {
        void playAt(queueRef.current, currentIndexRef.current ?? 0, currentTimeRef.current);
      });
    } else {
      player.pause();
      void saveProgress(track.trackId, currentTimeRef.current);
    }
  }, [playAt, saveProgress]);

  const goNext = useCallback(() => {
    const currentQueue = queueRef.current;
    const index = currentIndexRef.current;
    if (index === null || !currentQueue[index] || currentQueue.length === 0) return;
    if (shuffleRef.current && currentQueue.length > 1) {
      let nextIndex = index;
      while (nextIndex === index) nextIndex = Math.floor(Math.random() * currentQueue.length);
      void playAt(currentQueue, nextIndex, 0);
      return;
    }
    if (index < currentQueue.length - 1) {
      void playAt(currentQueue, index + 1, 0);
    } else {
      void playAt(currentQueue, 0, 0);
    }
  }, [playAt]);

  const seek = useCallback((seconds: number) => {
    const track = currentTrackRef.current;
    const player = audioRef.current;
    if (!track || !player) return;
    const next = Math.max(0, Math.min(seconds, track.durationSeconds));
    setCurrentTime(next);
    currentTimeRef.current = next;
    if (player.getAttribute("src")) {
      try {
        player.currentTime = next;
      } catch {
        // ignore
      }
    }
  }, []);

  const goPrev = useCallback(() => {
    if (currentTimeRef.current > 4) {
      seek(0);
      return;
    }
    const currentQueue = queueRef.current;
    const index = currentIndexRef.current;
    if (index === null || !currentQueue[index]) return;
    if (shuffleRef.current && currentQueue.length > 1) {
      let previousIndex = index;
      while (previousIndex === index) previousIndex = Math.floor(Math.random() * currentQueue.length);
      void playAt(currentQueue, previousIndex, 0);
      return;
    }
    if (index > 0) {
      void playAt(currentQueue, index - 1, 0);
    } else if (repeatRef.current === "all" && currentQueue.length > 1) {
      void playAt(currentQueue, currentQueue.length - 1, 0);
    } else {
      seek(0);
    }
  }, [playAt, seek]);

  const handleEnded = useCallback(() => {
    const track = currentTrackRef.current;
    const currentQueue = queueRef.current;
    const index = currentIndexRef.current;
    if (!track || index === null || !currentQueue[index]) return;
    const duration = track.durationSeconds;
    setCurrentTime(duration);
    currentTimeRef.current = duration;
    void saveProgress(track.trackId, duration);
    void releaseSession();
    if (repeatRef.current === "one") {
      void playAt(currentQueue, index, 0);
      return;
    }
    if (shuffleRef.current && currentQueue.length > 1) {
      let nextIndex = index;
      while (nextIndex === index) nextIndex = Math.floor(Math.random() * currentQueue.length);
      void playAt(currentQueue, nextIndex, 0);
      return;
    }
    if (index < currentQueue.length - 1) {
      void playAt(currentQueue, index + 1, 0);
    } else if (repeatRef.current === "all") {
      void playAt(currentQueue, 0, 0);
    } else {
      setIsPlaying(false);
    }
  }, [playAt, releaseSession, saveProgress]);

  const setVolume = useCallback((value: number) => {
    setVolumeState(Math.max(0, Math.min(1, value)));
    setMuted(false);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((value) => !value);
  }, []);

  const setPlaybackRate = useCallback((rate: number) => {
    if (RATES.includes(rate)) setPlaybackRateState(rate);
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((mode) => (mode === "off" ? "all" : mode === "all" ? "one" : "off"));
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((value) => !value);
  }, []);

  const setSleepTimer = useCallback((minutes: number | null) => {
    setSleepEndsAt(minutes && minutes > 0 ? Date.now() + minutes * 60_000 : null);
  }, []);

  const stop = useCallback(async () => {
    playSeq.current += 1;
    const player = audioRef.current;
    const track = currentTrackRef.current;
    if (track && currentTimeRef.current > 0.5) void saveProgress(track.trackId, currentTimeRef.current);
    if (player) {
      player.pause();
      player.removeAttribute("src");
      player.load();
    }
    setQueue([]);
    setCurrentIndex(null);
    setIsPlaying(false);
    setIsLoading(false);
    setCurrentTime(0);
    setQuota(null);
    currentTrackRef.current = null;
    await releaseSession();
    currentTimeRef.current = 0;
  }, [releaseSession, saveProgress]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (!raw) return;
      const prefs = JSON.parse(raw) as Record<string, unknown>;
      if (typeof prefs.volume === "number") setVolumeState(Math.max(0, Math.min(1, prefs.volume)));
      if (typeof prefs.muted === "boolean") setMuted(prefs.muted);
      if (typeof prefs.playbackRate === "number" && RATES.includes(prefs.playbackRate)) {
        setPlaybackRateState(prefs.playbackRate);
      }
      if (prefs.repeatMode === "off" || prefs.repeatMode === "all" || prefs.repeatMode === "one") {
        setRepeatMode(prefs.repeatMode);
      }
      if (typeof prefs.shuffle === "boolean") setShuffle(prefs.shuffle);
    } catch {
      // ignore invalid prefs
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ volume, muted, playbackRate, repeatMode, shuffle }),
      );
    } catch {
      // ignore
    }
    const player = audioRef.current;
    if (player) {
      player.volume = volume;
      player.muted = muted;
      player.defaultPlaybackRate = playbackRate;
      player.playbackRate = playbackRate;
    }
  }, [volume, muted, playbackRate, repeatMode, shuffle]);

  useEffect(() => {
    if (!sleepEndsAt) return;
    const delay = sleepEndsAt - Date.now();
    if (delay <= 0) {
      setSleepEndsAt(null);
      return;
    }
    const timer = window.setTimeout(() => {
      audioRef.current?.pause();
      setSleepEndsAt(null);
      toast("定时结束，已为你暂停播放", "info");
    }, delay);
    return () => window.clearTimeout(timer);
  }, [sleepEndsAt, toast]);

  useEffect(() => {
    if (!currentTrack || !isPlaying) return;
    const timer = window.setInterval(() => {
      if (currentTimeRef.current > 1) {
        void saveProgress(currentTrack.trackId, currentTimeRef.current);
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [currentTrack, isPlaying, saveProgress]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      const track = currentTrackRef.current;
      const player = audioRef.current;
      if (track && player?.getAttribute("src") && currentTimeRef.current > 0.5) {
        navigator.sendBeacon(
          "/api/progress",
          new Blob([JSON.stringify({ trackId: track.trackId, positionSeconds: currentTimeRef.current })], {
            type: "application/json",
          }),
        );
      }
      if (sessionIdRef.current) {
        navigator.sendBeacon(
          "/api/playback/release",
          new Blob([JSON.stringify({ sessionId: sessionIdRef.current })], { type: "application/json" }),
        );
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  useEffect(() => {
    controlsRef.current = { toggle, next: goNext, prev: goPrev, seek };
  });

  useEffect(() => {
    if (!currentTrack || !("mediaSession" in navigator)) return;
    const mediaSession = navigator.mediaSession;
    const artworkType = currentTrack.coverUrl?.toLowerCase().endsWith(".svg") ? "image/svg+xml" : "image/jpeg";
    try {
      mediaSession.metadata = new MediaMetadata({
        title: currentTrack.trackTitle,
        artist: currentTrack.circle,
        album: currentTrack.workTitle,
        artwork: currentTrack.coverUrl
          ? [{ src: currentTrack.coverUrl, sizes: "1200x800", type: artworkType }]
          : [],
      });
      const setAction = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
        try {
          mediaSession.setActionHandler(action, handler);
        } catch {
          // 当前浏览器不支持该媒体操作。
        }
      };
      setAction("play", () => controlsRef.current.toggle());
      setAction("pause", () => controlsRef.current.toggle());
      setAction("previoustrack", () => controlsRef.current.prev());
      setAction("nexttrack", () => controlsRef.current.next());
      setAction("seekto", (details) => {
        if (typeof details.seekTime === "number") controlsRef.current.seek(details.seekTime);
      });
    } catch {
      // Media Session 不是关键路径。
    }
    return () => {
      try {
        mediaSession.metadata = null;
        for (const action of ["play", "pause", "previoustrack", "nexttrack", "seekto"] as MediaSessionAction[]) {
          mediaSession.setActionHandler(action, null);
        }
      } catch {
        // ignore
      }
    };
  }, [currentTrack]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
    } catch {
      // ignore
    }
  }, [isPlaying]);

  useEffect(() => {
    if (!currentTrack || !("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: Math.max(1, currentTrack.durationSeconds),
        playbackRate,
        position: Math.min(currentTime, Math.max(1, currentTrack.durationSeconds)),
      });
    } catch {
      // ignore
    }
  }, [currentTime, currentTrack, playbackRate]);

  const value: PlayerContextValue = {
    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    isLoading,
    currentTime,
    duration: currentTrack?.durationSeconds ?? 0,
    volume,
    muted,
    playbackRate,
    repeatMode,
    shuffle,
    sleepEndsAt,
    quota,
    playQueue: playAt,
    toggle,
    next: goNext,
    prev: goPrev,
    seek,
    setVolume,
    toggleMute,
    setPlaybackRate,
    cycleRepeat,
    toggleShuffle,
    setSleepTimer,
    stop,
  };

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        className="audio-engine"
        preload="metadata"
        playsInline
        aria-hidden="true"
        onTimeUpdate={(event) => {
          const time = event.currentTarget.currentTime;
          currentTimeRef.current = time;
          setCurrentTime(time);
        }}
        onPlay={() => setIsPlaying(true)}
        onPlaying={() => {
          setIsPlaying(true);
          setIsLoading(false);
        }}
        onCanPlay={() => setIsLoading(false)}
        onWaiting={() => {
          if (audioRef.current?.getAttribute("src")) setIsLoading(true);
        }}
        onPause={() => {
          setIsPlaying(false);
          const track = currentTrackRef.current;
          const player = audioRef.current;
          if (track && player?.getAttribute("src") && currentTimeRef.current > 0.5) {
            void saveProgress(track.trackId, currentTimeRef.current);
          }
        }}
        onEnded={handleEnded}
        onError={(event) => {
          const player = event.currentTarget;
          if (!player.getAttribute("src") || player.error?.code === 1) return;
          setIsLoading(false);
          setIsPlaying(false);
          toast("音频加载失败，播放链接可能已过期，请重新点击播放", "error");
        }}
      />
    </PlayerContext.Provider>
  );
}
