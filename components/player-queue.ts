import type { WorkDetail } from "@/lib/catalog";

export type QueueTrack = {
  trackId: string;
  trackTitle: string;
  durationSeconds: number;
  trackNumber: number;
  workId: string;
  workTitle: string;
  circle: string;
  coverUrl: string | null;
  resumeAt?: number;
};

export function buildWorkQueue(work: WorkDetail): QueueTrack[] {
  return work.tracks.map((track) => ({
    trackId: track.id,
    trackTitle: track.title,
    durationSeconds: track.durationSeconds,
    trackNumber: track.trackNumber,
    workId: work.id,
    workTitle: work.title,
    circle: work.circle,
    coverUrl: work.coverUrl,
    resumeAt: work.progress[track.id] ?? 0,
  }));
}
