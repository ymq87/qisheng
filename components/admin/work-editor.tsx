"use client";

import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  Clock3,
  FolderPlus,
  GripVertical,
  ImagePlus,
  Info,
  LoaderCircle,
  Music2,
  RefreshCw,
  Save,
  Send,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { useToast } from "@/components/toast-provider";
import type { AdminTrack, AdminWork } from "@/lib/admin";
import {
  ALLOWED_LANGUAGES,
  AUDIO_TYPES,
  COVER_TYPES,
  MB,
} from "@/lib/config";
import { cx, formatBytes, formatDuration, formatLongDuration, LANGUAGE_LABELS } from "@/lib/utils";
import { DeleteWorkButton } from "./admin-work-actions";

const AUDIO_TYPE_BY_EXT: Record<string, keyof typeof AUDIO_TYPES> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  webm: "audio/webm",
  flac: "audio/flac",
};

const COVER_TYPE_BY_EXT: Record<string, keyof typeof COVER_TYPES> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const MAX_AUDIO_BYTES = 100 * MB;
const MAX_COVER_BYTES = 5 * MB;

type EditorTrack = {
  rowId: string;
  id: string | null;
  title: string;
  originalTitle: string;
  durationSeconds: number;
  sizeBytes: number;
  contentType: string;
  storageKey?: string;
  file?: File;
  status: "staged" | "uploading" | "ready" | "error";
  progress: number;
  error?: string;
  isDemo?: boolean;
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请稍后再试";
}

async function apiJson(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) {
    throw new Error((data?.error?.message as string | undefined) ?? `请求失败（${response.status}）`);
  }
  return data as Record<string, any>;
}

function inferAudioContentType(file: File) {
  const type = (file.type || "").split(";")[0].trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(AUDIO_TYPES, type)) return type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return AUDIO_TYPE_BY_EXT[ext] ?? null;
}

function inferCoverContentType(file: File) {
  const type = (file.type || "").split(";")[0].trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(COVER_TYPES, type)) return type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return COVER_TYPE_BY_EXT[ext] ?? null;
}

function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(url);
    };
    const finish = (value?: number, error?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error || value === undefined) reject(error ?? new Error("无法读取音频时长"));
      else resolve(value);
    };
    const timer = window.setTimeout(
      () => finish(undefined, new Error("读取音频时长超时，请检查文件是否完整")),
      15_000,
    );
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const duration = audio.duration;
      if (Number.isFinite(duration) && duration > 0) finish(Math.round(duration));
      else finish(undefined, new Error("浏览器无法识别这个音频的时长，请换一个文件"));
    };
    audio.onerror = () => finish(undefined, new Error("浏览器无法解码这个音频，请换用 MP3 / WAV / M4A / OGG / FLAC"));
    audio.src = url;
  });
}

function xhrPut(url: string, file: File, headers: Record<string, string>, onProgress: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === "content-type" || key.toLowerCase() === "content-length") {
        xhr.setRequestHeader(key, value);
      }
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
        return;
      }
      let message = `上传失败（HTTP ${xhr.status}）`;
      try {
        const body = JSON.parse(xhr.responseText) as { error?: { message?: string }; message?: string };
        message = body?.error?.message || body?.message || message;
      } catch {
        // ignore non-JSON error body
      }
      reject(new Error(message));
    };
    xhr.onerror = () =>
      reject(new Error("上传连接中断：请检查网络，并确认 Filebase 已允许当前站点域名跨域上传"));
    xhr.onabort = () => reject(new Error("上传已被取消"));
    xhr.send(file);
  });
}

async function uploadAssetToStorage(
  workId: string,
  kind: "cover" | "audio",
  file: File,
  contentType: string,
  onProgress: (percent: number) => void,
) {
  const presign = await apiJson("/api/admin/uploads/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workId, kind, contentType, sizeBytes: file.size }),
  });
  const headers: Record<string, string> = { ...(presign.headers ?? {}), "Content-Type": contentType };
  await xhrPut(String(presign.url), file, headers, onProgress);
  return { key: String(presign.key), contentType, sizeBytes: file.size };
}

export function WorkEditor({ initial }: { initial: AdminWork | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const workIdRef = useRef<string | null>(initial?.id ?? null);
  const previewUrlRef = useRef<string | null>(null);
  const [workId, setWorkId] = useState<string | null>(initial?.id ?? null);
  const [status, setStatus] = useState<"draft" | "published">(initial?.status ?? "draft");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [circle, setCircle] = useState(initial?.circle ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [tagsText, setTagsText] = useState(initial?.tags.join("，") ?? "");
  const [performersText, setPerformersText] = useState(initial?.performers.join("，") ?? "");
  const [language, setLanguage] = useState(initial?.language ?? "zh-CN");
  const [maturity, setMaturity] = useState<"all" | "adult">(initial?.maturity ?? "all");
  const [isFeatured, setIsFeatured] = useState(initial?.isFeatured ?? false);
  const [coverUrl, setCoverUrl] = useState<string | null>(initial?.coverUrl ?? null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverProgress, setCoverProgress] = useState(0);
  const [coverError, setCoverError] = useState("");
  const [coverDragging, setCoverDragging] = useState(false);
  const [tracks, setTracks] = useState<EditorTrack[]>(() =>
    (initial?.tracks ?? []).map((track: AdminTrack) => ({
      rowId: track.id,
      id: track.id,
      title: track.title,
      originalTitle: track.title,
      durationSeconds: track.durationSeconds,
      sizeBytes: track.sizeBytes,
      contentType: track.contentType,
      storageKey: track.storageKey,
      status: "ready",
      progress: 100,
      isDemo: track.isDemo,
    })),
  );
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState("");
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const trackInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const swapPreview = (next: string | null) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = next;
    setCoverPreview(next);
  };

  const payload = () => ({
    title: title.trim(),
    circle: circle.trim(),
    description: description.trim(),
    language,
    maturity,
    isFeatured,
    tags: tagsText,
    performers: performersText,
  });

  const basicValid = title.trim().length > 0 && circle.trim().length > 0;
  const allTracksReady =
    tracks.length > 0 && tracks.every((track) => Boolean(track.id) && track.status === "ready");
  const coverReady = Boolean(coverUrl) && !coverUploading;
  const uploadingNow =
    saving || coverUploading || tracks.some((track) => track.status === "uploading");
  const canPublish = basicValid && allTracksReady && coverReady && !uploadingNow;
  const canReorder =
    tracks.length > 1 &&
    tracks.every((track) => Boolean(track.id) && track.status === "ready") &&
    !saving;

  const performCoverUpload = async (targetId: string, file: File) => {
    const contentType = inferCoverContentType(file);
    if (!contentType) throw new Error("封面仅支持 JPG、PNG、WEBP");
    setCoverUploading(true);
    setCoverProgress(0);
    setCoverError("");
    try {
      const uploaded = await uploadAssetToStorage(targetId, "cover", file, contentType, setCoverProgress);
      const data = await apiJson(`/api/admin/works/${targetId}/cover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: uploaded.key, contentType, sizeBytes: file.size }),
      });
      setCoverUrl(String(data.coverUrl));
      setCoverFile(null);
      setCoverError("");
      swapPreview(null);
      return String(data.coverUrl);
    } catch (error) {
      const message = errorMessage(error);
      setCoverError(message);
      throw error;
    } finally {
      setCoverUploading(false);
    }
  };

  const chooseCover = async (file: File | undefined) => {
    if (!file || saving || coverUploading) return;
    const contentType = inferCoverContentType(file);
    if (!contentType) {
      toast("封面仅支持 JPG、PNG、WEBP 图片", "error");
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      toast("封面不能超过 5 MB，请先压缩后再上传", "error");
      return;
    }
    setCoverFile(file);
    setCoverError("");
    swapPreview(URL.createObjectURL(file));
    setCoverProgress(0);
    if (!workIdRef.current) return;
    try {
      await performCoverUpload(workIdRef.current, file);
      toast("封面已更新", "success");
    } catch (error) {
      swapPreview(null);
      setCoverFile(file);
      toast(`封面上传失败：${errorMessage(error)}`, "error");
    }
  };

  const performTrackUpload = async (row: EditorTrack, targetId: string) => {
    if (!row.file) throw new Error("缺少待上传的音频文件");
    const trimmedTitle = row.title.trim();
    if (!trimmedTitle) throw new Error("音轨标题不能为空");
    setTracks((current) =>
      current.map((item) =>
        item.rowId === row.rowId
          ? { ...item, title: trimmedTitle, status: "uploading", progress: 0, error: undefined }
          : item,
      ),
    );
    try {
      const uploaded = await uploadAssetToStorage(targetId, "audio", row.file, row.contentType, (percent) => {
        setTracks((current) =>
          current.map((item) => (item.rowId === row.rowId ? { ...item, progress: percent } : item)),
        );
      });
      const data = await apiJson(`/api/admin/works/${targetId}/tracks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: uploaded.key,
          title: trimmedTitle,
          contentType: row.contentType,
          sizeBytes: row.file.size,
          durationSeconds: row.durationSeconds,
        }),
      });
      const saved = data.track as { id: string; title: string; durationSeconds: number; sizeBytes: number; storageKey: string };
      setTracks((current) =>
        current.map((item) =>
          item.rowId === row.rowId
            ? {
                ...item,
                id: saved.id,
                title: saved.title,
                originalTitle: saved.title,
                durationSeconds: saved.durationSeconds,
                sizeBytes: saved.sizeBytes,
                storageKey: saved.storageKey,
                status: "ready",
                progress: 100,
                error: undefined,
              }
            : item,
        ),
      );
      return saved;
    } catch (error) {
      const message = errorMessage(error);
      setTracks((current) =>
        current.map((item) =>
          item.rowId === row.rowId ? { ...item, status: "error", error: message } : item,
        ),
      );
      throw error;
    }
  };

  const handleTrackFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    if (saving) return;
    if (tracks.some((track) => track.status === "uploading")) {
      toast("请等待当前音轨上传完成后再添加新的文件", "info");
      return;
    }
    if (tracks.length + files.length > 60) {
      toast("单部作品最多支持 60 首音轨", "error");
      return;
    }
    const valid: EditorTrack[] = [];
    for (const file of files) {
      const contentType = inferAudioContentType(file);
      if (!contentType) {
        toast(`「${file.name}」格式不支持，仅支持 MP3 / WAV / M4A / OGG / WEBM / FLAC`, "error");
        continue;
      }
      if (file.size > MAX_AUDIO_BYTES) {
        toast(`「${file.name}」超过 100 MB 上限，请压缩音频码率后再上传`, "error");
        continue;
      }
      if (file.size <= 0) {
        toast(`「${file.name}」是空文件`, "error");
        continue;
      }
      try {
        const durationSeconds = await readAudioDuration(file);
        if (durationSeconds < 1) throw new Error("音频时长不足 1 秒");
        const cleanTitle = file.name.replace(/\.[^.]+$/, "").trim().slice(0, 120) || "未命名音轨";
        valid.push({
          rowId: `tmp_${crypto.randomUUID()}`,
          id: null,
          title: cleanTitle,
          originalTitle: cleanTitle,
          durationSeconds,
          sizeBytes: file.size,
          contentType,
          file,
          status: workIdRef.current ? "uploading" : "staged",
          progress: 0,
        });
      } catch (error) {
        toast(`「${file.name}」${errorMessage(error)}`, "error");
      }
    }
    if (valid.length === 0) return;
    setTracks((current) => [...current, ...valid]);
    if (!workIdRef.current) {
      toast(`已添加 ${valid.length} 首音轨，保存草稿时会一并上传`, "info");
      return;
    }
    const targetId = workIdRef.current;
    for (const row of valid) {
      try {
        await performTrackUpload(row, targetId);
        toast(`「${row.title}」上传完成`, "success");
      } catch (error) {
        toast(`「${row.title}」上传失败：${errorMessage(error)}`, "error");
      }
    }
  };

  const retryTrack = async (row: EditorTrack) => {
    if (!workIdRef.current || row.status === "uploading") return;
    try {
      await performTrackUpload(row, workIdRef.current);
      setEditorError("");
      toast(`「${row.title}」已重新上传并保存`, "success");
    } catch (error) {
      toast(`「${row.title}」仍然上传失败：${errorMessage(error)}`, "error");
    }
  };

  const retryCover = async () => {
    if (!workIdRef.current || !coverFile || coverUploading) return;
    try {
      await performCoverUpload(workIdRef.current, coverFile);
      setEditorError("");
      toast("封面已重新上传并保存", "success");
    } catch (error) {
      toast(`封面仍然上传失败：${errorMessage(error)}`, "error");
    }
  };

  const handleCreate = async () => {
    if (saving) return;
    if (!basicValid) {
      setEditorError("请先填写作品标题和创作者 / 社团名称");
      return;
    }
    setSaving(true);
    setEditorError("");
    try {
      let targetId = workIdRef.current;
      if (!targetId) {
        const created = await apiJson("/api/admin/works", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload()),
        });
        targetId = String(created.id);
        workIdRef.current = targetId;
        setWorkId(targetId);
      }
      const failures: string[] = [];
      if (coverFile) {
        try {
          await performCoverUpload(targetId, coverFile);
        } catch (error) {
          failures.push(`封面：${errorMessage(error)}`);
        }
      }
      for (const row of tracks) {
        if (!row.file || row.status === "ready" || row.status === "uploading") continue;
        try {
          await performTrackUpload(row, targetId);
        } catch (error) {
          failures.push(`「${row.title || row.file.name}」：${errorMessage(error)}`);
        }
      }
      if (failures.length > 0) {
        setEditorError(
          `草稿已创建，但有 ${failures.length} 项未能完成上传：${failures[0]}。可以在本页重试，或进入草稿页稍后继续处理。`,
        );
        toast("草稿已保存，但有文件上传失败，请查看页面提示", "error");
        setSaving(false);
        return;
      }
      toast("草稿、资料与素材已保存", "success");
      setSaving(false);
      router.replace(`/admin/works/${targetId}`);
    } catch (error) {
      setEditorError(errorMessage(error));
      toast(errorMessage(error), "error");
      setSaving(false);
    }
  };

  const handleSave = async (requestedStatus?: "published" | "draft") => {
    if (!workIdRef.current || saving) return;
    if (!basicValid) {
      setEditorError("请先填写作品标题和创作者 / 社团名称");
      return;
    }
    if (requestedStatus === "published" && !canPublish) {
      toast("发布前请确认封面已上传、至少有一首音轨，并且没有文件正在上传", "info");
      return;
    }
    setSaving(true);
    setEditorError("");
    try {
      await apiJson(`/api/admin/works/${workIdRef.current}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload(), ...(requestedStatus ? { status: requestedStatus } : {}) }),
      });
      if (requestedStatus) setStatus(requestedStatus);
      toast(
        requestedStatus === "published"
          ? "作品已发布，现在可以在公开页面查看"
          : requestedStatus === "draft"
            ? "作品已撤回为草稿，公开页面不再展示"
            : status === "published"
              ? "作品修改已保存"
              : "草稿信息已保存",
        "success",
      );
      router.refresh();
    } catch (error) {
      setEditorError(errorMessage(error));
      toast(errorMessage(error), "error");
    } finally {
      setSaving(false);
    }
  };

  const saveTrackTitle = async (row: EditorTrack) => {
    const trimmed = row.title.trim();
    if (!trimmed) {
      setTracks((current) =>
        current.map((item) => (item.rowId === row.rowId ? { ...item, title: row.originalTitle || "未命名音轨" } : item)),
      );
      toast("音轨标题不能为空，已恢复原标题", "info");
      return;
    }
    if (!row.id) {
      setTracks((current) =>
        current.map((item) => (item.rowId === row.rowId ? { ...item, title: trimmed } : item)),
      );
      return;
    }
    if (trimmed === row.originalTitle) return;
    try {
      await apiJson(`/api/admin/tracks/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      setTracks((current) =>
        current.map((item) =>
          item.rowId === row.rowId ? { ...item, title: trimmed, originalTitle: trimmed } : item,
        ),
      );
      toast(`音轨标题已保存为「${trimmed}」`, "success");
    } catch (error) {
      toast(errorMessage(error), "error");
    }
  };

  const moveTrack = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= tracks.length || !canReorder) return;
    const previous = tracks;
    const next = [...tracks];
    [next[index], next[target]] = [next[target], next[index]];
    setTracks(next);
    if (!workIdRef.current) return;
    try {
      await apiJson(`/api/admin/works/${workIdRef.current}/tracks`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackIds: next.map((track) => track.id) }),
      });
    } catch (error) {
      setTracks(previous);
      toast(`排序保存失败：${errorMessage(error)}`, "error");
    }
  };

  const removeTrack = async (row: EditorTrack) => {
    if (row.status === "uploading" || saving) return;
    if (!row.id) {
      setTracks((current) => current.filter((item) => item.rowId !== row.rowId));
      return;
    }
    const confirmed = window.confirm(
      `确定删除音轨「${row.title}」吗？\n\n对应的音频文件也会从存储中删除，此操作不可恢复。`,
    );
    if (!confirmed) return;
    try {
      await apiJson(`/api/admin/tracks/${row.id}`, { method: "DELETE" });
      setTracks((current) => current.filter((item) => item.rowId !== row.rowId));
      toast(`音轨「${row.title}」已删除`, "success");
      router.refresh();
    } catch (error) {
      toast(errorMessage(error), "error");
    }
  };

  const uploadingCount =
    tracks.filter((track) => track.status === "uploading").length + (coverUploading ? 1 : 0);
  const totalDuration = tracks.reduce((sum, track) => sum + track.durationSeconds, 0);

  return (
    <div className="editor-page">
      <div className="editor-top">
        <div className="editor-top-left">
          <Link href="/admin/works" className="editor-back">
            <ArrowLeft size={16} />
            返回作品管理
          </Link>
          <div className="editor-title-row">
            <h2>{workId ? title.trim() || "未命名作品" : "新建作品"}</h2>
            <span className={`status-pill status-pill--${status}`}>{status === "published" ? "已发布" : "草稿"}</span>
            {workId ? <span className="editor-work-id">{workId}</span> : null}
          </div>
        </div>
        <div className="editor-top-actions">
          {!workId ? (
            <button type="button" className="btn btn-accent" onClick={handleCreate} disabled={!basicValid || saving}>
              {saving ? <LoaderCircle size={18} className="spin" /> : <UploadCloud size={18} />}
              {saving ? (uploadingCount > 0 ? `正在上传（${uploadingCount} 项）…` : "正在创建草稿…") : "保存草稿并上传"}
            </button>
          ) : status === "draft" ? (
            <>
              <button type="button" className="btn btn-outline" onClick={() => handleSave()} disabled={!basicValid || saving}>
                <Save size={17} />
                保存信息
              </button>
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => handleSave("published")}
                disabled={!canPublish || saving}
                title={!canPublish ? "需要封面、至少一首已上传完成的音轨，且没有上传任务" : undefined}
              >
                {saving ? <LoaderCircle size={18} className="spin" /> : <Send size={17} />}
                {saving ? "处理中…" : "发布作品"}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-accent" onClick={() => handleSave()} disabled={!basicValid || saving}>
                {saving ? <LoaderCircle size={18} className="spin" /> : <Save size={17} />}
                {saving ? "保存中…" : "保存修改"}
              </button>
              <button
                type="button"
                className="btn btn-outline editor-withdraw"
                onClick={() => handleSave("draft")}
                disabled={!basicValid || saving}
              >
                撤回为草稿
              </button>
            </>
          )}
        </div>
      </div>

      {editorError ? (
        <div className="editor-alert" role="alert">
          <CircleAlert size={19} />
          <span>{editorError}</span>
          {workId && editorError.startsWith("草稿已创建") ? (
            <button type="button" className="btn btn-sm btn-dark" onClick={() => router.push(`/admin/works/${workId}`)}>
              进入草稿页
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="editor-grid">
        <div className="editor-main">
          <section className="editor-card">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">BASIC INFORMATION</p>
                <h3>基本信息</h3>
              </div>
              <span className="editor-heading-note">带 * 的字段会显示在公开作品页</span>
            </div>
            <div className="field-grid-2">
              <label className="field">
                <span className="field-label">作品标题 *</span>
                <input
                  className="field-input"
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={80}
                  placeholder="例如：雨夜慢车"
                  disabled={saving}
                  required
                />
              </label>
              <label className="field">
                <span className="field-label">创作者 / 社团 *</span>
                <input
                  className="field-input"
                  type="text"
                  value={circle}
                  onChange={(event) => setCircle(event.target.value)}
                  maxLength={60}
                  placeholder="例如：拾雨声场"
                  disabled={saving}
                  required
                />
              </label>
            </div>
            <label className="field">
              <span className="field-label">作品简介</span>
              <textarea
                className="field-input field-textarea"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={4000}
                rows={6}
                placeholder="写下这部作品的氛围、适合收听的场景，以及任何想对听众说的话。空行会被保留为段落。"
                disabled={saving}
              />
              <span className="field-hint">{description.length} / 4000 字符。简介为空也可以保存，但建议至少写一段背景。</span>
            </label>
            <div className="field-grid-2">
              <label className="field">
                <span className="field-label">标签</span>
                <input
                  className="field-input"
                  type="text"
                  value={tagsText}
                  onChange={(event) => setTagsText(event.target.value)}
                  placeholder="雨夜，白噪音，助眠"
                  disabled={saving}
                />
                <span className="field-hint">用逗号、顿号或换行分隔，最多 12 个；每个标签最多 16 个字符。</span>
              </label>
              <label className="field">
                <span className="field-label">参演 / 拟音 / 制作</span>
                <input
                  className="field-input"
                  type="text"
                  value={performersText}
                  onChange={(event) => setPerformersText(event.target.value)}
                  placeholder="拾雨声场，林屿"
                  disabled={saving}
                />
                <span className="field-hint">可填写声优、拟音师或制作人，最多 12 个名字。</span>
              </label>
            </div>
            <div className="field-grid-3">
              <label className="field">
                <span className="field-label">语言</span>
                <select
                  className="field-input"
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                  disabled={saving}
                >
                  {ALLOWED_LANGUAGES.map((code) => (
                    <option key={code} value={code}>
                      {LANGUAGE_LABELS[code]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">内容分级</span>
                <select
                  className="field-input"
                  value={maturity}
                  onChange={(event) => setMaturity(event.target.value === "adult" ? "adult" : "all")}
                  disabled={saving}
                >
                  <option value="all">全年龄</option>
                  <option value="adult">18+ 成人向（需年龄确认）</option>
                </select>
                <span className="field-hint">成人向作品会先显示年龄确认，未确认时不会加载音轨与简介。</span>
              </label>
              <div className="field">
                <span className="field-label">编辑推荐</span>
                <button
                  type="button"
                  className={cx("toggle-switch-row toggle-switch-row--compact", isFeatured && "is-on")}
                  onClick={() => setIsFeatured((value) => !value)}
                  role="switch"
                  aria-checked={isFeatured}
                  disabled={saving}
                >
                  <span className="toggle-track">
                    <i />
                  </span>
                  <span>
                    <strong>{isFeatured ? "已加入编辑精选" : "普通作品"}</strong>
                    <small>精选作品会优先出现在首页“编辑精选”区域。</small>
                  </span>
                </button>
              </div>
            </div>
          </section>

          <section className="editor-card">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">TRACK LIST</p>
                <h3>音轨目录</h3>
              </div>
              <div className="editor-track-summary">
                <span>
                  <Music2 size={15} /> {tracks.length} 首 · {formatLongDuration(totalDuration)}
                </span>
                <button
                  type="button"
                  className="btn btn-dark btn-sm"
                  onClick={() => trackInputRef.current?.click()}
                  disabled={saving}
                >
                  <FolderPlus size={16} />
                  添加音轨
                </button>
                <input
                  ref={trackInputRef}
                  type="file"
                  accept=".mp3,.wav,.m4a,.ogg,.webm,.flac,audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/webm,audio/flac"
                  multiple
                  className="sr-only"
                  onChange={(event) => {
                    if (event.target.files) void handleTrackFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
              </div>
            </div>
            <p className="editor-track-help">
              支持 MP3、WAV、M4A、OGG、WEBM、FLAC，单个文件不超过 100 MB。选择文件后会自动读取时长；
              草稿作品会先暂存在本页，保存草稿时再上传；已创建的作品会立即上传到 Filebase。
            </p>
            {tracks.length === 0 ? (
              <button
                type="button"
                className="track-dropzone"
                onClick={() => trackInputRef.current?.click()}
                disabled={saving}
              >
                <span className="track-dropzone-icon">
                  <Music2 size={26} />
                </span>
                <strong>还没有音轨</strong>
                <span>点击选择音频文件（可一次多选）</span>
              </button>
            ) : (
              <div className="editor-tracks">
                {tracks.map((row, index) => (
                  <div
                    key={row.rowId}
                    className={cx(
                      "editor-track-row",
                      row.status === "error" && "has-error",
                      row.status === "uploading" && "is-uploading",
                    )}
                  >
                    <span className="editor-track-drag" aria-hidden="true">
                      <GripVertical size={17} />
                    </span>
                    <span className="editor-track-number">{String(index + 1).padStart(2, "0")}</span>
                    <div className="editor-track-main">
                      <input
                        className="editor-track-title-input"
                        type="text"
                        value={row.title}
                        onChange={(event) =>
                          setTracks((current) =>
                            current.map((item) =>
                              item.rowId === row.rowId ? { ...item, title: event.target.value } : item,
                            ),
                          )
                        }
                        onBlur={() => void saveTrackTitle(row)}
                        maxLength={120}
                        aria-label={`第 ${index + 1} 首音轨标题`}
                        disabled={row.status === "uploading" || row.status === "ready" && saving}
                      />
                      <div className="editor-track-meta">
                        <span>
                          <Clock3 size={13} />
                          {formatDuration(row.durationSeconds)}
                        </span>
                        <span>{formatBytes(row.sizeBytes)}</span>
                        <span className="editor-track-filetype">{row.contentType.replace("audio/", "").toUpperCase()}</span>
                        {row.file ? <span className="editor-track-filename">{row.file.name}</span> : null}
                        {row.isDemo ? <span className="admin-mini-badge">内置演示</span> : null}
                      </div>
                      {row.status === "uploading" ? (
                        <div className="editor-track-progress">
                          <div className="admin-progress admin-progress--accent">
                            <span style={{ width: `${row.progress}%` }} />
                          </div>
                          <small>上传中 {row.progress}%</small>
                        </div>
                      ) : null}
                      {row.status === "error" ? (
                        <div className="editor-track-error" role="alert">
                          <CircleAlert size={14} />
                          <span>{row.error ?? "上传失败"}</span>
                          {row.file && workId ? (
                            <button type="button" className="admin-row-action" onClick={() => void retryTrack(row)}>
                              <RefreshCw size={13} />
                              重试
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <span className={`track-edit-status track-edit-status--${row.status}`}>
                      {row.status === "staged"
                        ? "待上传"
                        : row.status === "uploading"
                          ? "上传中"
                          : row.status === "ready"
                            ? "已保存"
                            : "失败"}
                    </span>
                    <div className="editor-track-actions">
                      <button
                        type="button"
                        className="icon-button icon-button--sm"
                        onClick={() => void moveTrack(index, -1)}
                        disabled={!canReorder || index === 0}
                        aria-label={`上移 ${row.title}`}
                        title="上移"
                      >
                        <ChevronUp size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-button icon-button--sm"
                        onClick={() => void moveTrack(index, 1)}
                        disabled={!canReorder || index === tracks.length - 1}
                        aria-label={`下移 ${row.title}`}
                        title="下移"
                      >
                        <ChevronDown size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-button icon-button--sm icon-button--danger"
                        onClick={() => void removeTrack(row)}
                        disabled={saving || row.status === "uploading"}
                        aria-label={`删除 ${row.title}`}
                        title="删除音轨"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="editor-track-footnote">
              <Info size={15} />
              修改已有音轨的标题后，点击输入框外或按 Tab 即可保存。排序在全部音轨上传完成后可用。
            </p>
          </section>
        </div>

        <aside className="editor-aside">
          <section className="editor-card editor-cover-card">
            <div className="panel-heading panel-heading--compact">
              <div>
                <p className="eyebrow">COVER ART</p>
                <h3>作品封面</h3>
              </div>
              {coverReady ? <span className="editor-ok"><CircleCheck size={15} /> 已就绪</span> : null}
            </div>
            <div
              className={cx(
                "editor-cover-preview",
                coverDragging && "is-dragging",
                !coverPreview && !coverUrl && "is-empty",
              )}
              onDragOver={(event: DragEvent<HTMLDivElement>) => {
                event.preventDefault();
                setCoverDragging(true);
              }}
              onDragLeave={() => setCoverDragging(false)}
              onDrop={(event: DragEvent<HTMLDivElement>) => {
                event.preventDefault();
                setCoverDragging(false);
                void chooseCover(event.dataTransfer.files?.[0]);
              }}
            >
              {coverPreview || coverUrl ? (
                <img src={coverPreview ?? coverUrl ?? ""} alt="作品封面预览" />
              ) : (
                <div className="editor-cover-empty">
                  <ImagePlus size={30} />
                  <span>3:2 横版封面</span>
                </div>
              )}
              {coverUploading ? (
                <div className="editor-cover-overlay">
                  <LoaderCircle size={24} className="spin" />
                  <span>封面上传中 {coverProgress}%</span>
                </div>
              ) : null}
            </div>
            <div className="editor-cover-actions">
              <button
                type="button"
                className="btn btn-outline btn-block"
                onClick={() => coverInputRef.current?.click()}
                disabled={saving || coverUploading}
              >
                <ImagePlus size={17} />
                {coverUrl || coverPreview ? "更换封面" : "选择封面图片"}
              </button>
              <input
                ref={coverInputRef}
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                onChange={(event: ChangeEvent<HTMLInputElement>) => {
                  void chooseCover(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              {coverFile && !workId ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setCoverFile(null);
                    swapPreview(null);
                    setCoverError("");
                  }}
                  disabled={saving}
                >
                  移除待上传封面
                </button>
              ) : null}
              {coverError ? (
                <div className="editor-cover-error" role="alert">
                  <CircleAlert size={15} />
                  <span>{coverError}</span>
                  {coverFile && workId ? (
                    <button type="button" className="admin-row-action" onClick={() => void retryCover()}>
                      <RefreshCw size={13} />
                      重试
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <p className="editor-field-note">支持 JPG、PNG、WEBP，不超过 5 MB。建议 3:2 横版（如 1200×800），卡片会按 3:2 等比裁切。也可以直接把图片拖进上方预览框。</p>
          </section>

          <section className="editor-card editor-checklist-card">
            <div className="panel-heading panel-heading--compact">
              <div>
                <p className="eyebrow">PUBLISH CHECKLIST</p>
                <h3>发布前检查</h3>
              </div>
            </div>
            <ul className="editor-checklist">
              <li className={basicValid ? "is-done" : ""}>
                {basicValid ? <Check size={16} /> : <span className="check-dot" />}
                <span>标题与创作者已填写</span>
              </li>
              <li className={coverReady ? "is-done" : ""}>
                {coverReady ? <Check size={16} /> : <span className="check-dot" />}
                <span>封面已上传到存储</span>
              </li>
              <li className={allTracksReady ? "is-done" : ""}>
                {allTracksReady ? <Check size={16} /> : <span className="check-dot" />}
                <span>至少 1 首音轨，且全部上传完成</span>
              </li>
              <li className={!uploadingNow ? "is-done" : ""}>
                {!uploadingNow ? <Check size={16} /> : <span className="check-dot" />}
                <span>没有正在进行的上传任务</span>
              </li>
            </ul>
            {status === "draft" && workId ? (
              <button
                type="button"
                className="btn btn-accent btn-block"
                onClick={() => handleSave("published")}
                disabled={!canPublish || saving}
              >
                {saving ? <LoaderCircle size={17} className="spin" /> : <Send size={17} />}
                {saving ? "处理中…" : "确认发布作品"}
              </button>
            ) : null}
            <p className="editor-field-note">
              {status === "draft"
                ? "草稿只在管理后台可见；发布后普通用户可以浏览，登录用户可以播放、收藏。"
                : "作品当前已公开。修改信息后会立即反映在公开页面；撤回为草稿会立即下架。"}
            </p>
          </section>

          {workId ? (
            <section className="editor-card editor-danger-card">
              <div className="panel-heading panel-heading--compact">
                <div>
                  <p className="eyebrow">DANGER ZONE</p>
                  <h3>删除作品</h3>
                </div>
              </div>
              <p>删除会同时清理 Filebase 上的封面、音轨，以及全部收藏和收听进度，无法恢复。</p>
              <DeleteWorkButton workId={workId} workTitle={title || initial?.title || workId} />
            </section>
          ) : (
            <section className="editor-card editor-info-card">
              <Star size={18} />
              <div>
                <h3>两步即可发布</h3>
                <p>先填写资料并选择封面和音轨，点击“保存草稿并上传”。上传完成后会自动进入编辑页，检查无误再点“发布作品”。</p>
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
