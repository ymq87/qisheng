import { ArrowUpRight, Headphones, Heart, Play } from "lucide-react";
import Link from "next/link";
import type { WorkCard as WorkCardType } from "@/lib/catalog";
import { cx, formatDate, formatDuration, formatPlayCount, languageLabel } from "@/lib/utils";
import { FavoriteButton } from "./favorite-button";

export function WorkCard({
  work,
  variant = "default",
  priority = false,
}: {
  work: WorkCardType;
  variant?: "default" | "featured";
  priority?: boolean;
}) {
  const isNew = Boolean(work.publishedAt && Date.now() - work.publishedAt < 8 * 86_400_000);
  return (
    <article className={cx("work-card", variant === "featured" && "work-card--featured")}>
      <div className="card-cover-wrap">
        <Link href={`/works/${work.id}`} className="card-cover-link" aria-label={`查看作品：${work.title}`}>
          {work.coverUrl ? (
            <img
              src={work.coverUrl}
              alt={`${work.title} 封面`}
              className="card-cover"
              loading={priority ? "eager" : "lazy"}
              decoding="async"
            />
          ) : (
            <div className="card-cover card-cover--placeholder">
              <Headphones size={42} />
              <span>栖声</span>
            </div>
          )}
          <span className="card-cover-shade" aria-hidden="true" />
          <span className="badge badge-code">{work.id}</span>
          {work.maturity === "adult" ? <span className="badge badge-adult">18+</span> : null}
          {isNew && work.maturity !== "adult" ? <span className="badge badge-new">NEW</span> : null}
          <span className="badge badge-cover-meta">
            <Headphones size={12} />
            {work.trackCount} 首 · {formatDuration(work.totalDuration)}
          </span>
          <span className="card-cover-play" aria-hidden="true">
            <Play size={21} fill="currentColor" />
          </span>
        </Link>
        <FavoriteButton
          workId={work.id}
          initialFavorited={work.isFavorited}
          initialCount={work.favoriteCount}
        />
      </div>
      <div className="card-body">
        <div className="card-kicker">
          <span className="card-kicker-label">
            {work.isFeatured ? "编辑精选" : languageLabel(work.language)}
            {work.maturity === "adult" ? " · 仅限成人" : ""}
          </span>
          <span className="card-fav-meta">
            <Heart size={13} />
            {formatPlayCount(work.favoriteCount)}
          </span>
        </div>
        <Link href={`/works/${work.id}`} className="card-title-link">
          <h3 className="card-title">{work.title}</h3>
        </Link>
        <p className="card-creator">
          {work.circle}
          {work.performers.filter((person) => person !== work.circle).length > 0
            ? ` · ${work.performers.filter((person) => person !== work.circle).slice(0, 2).join(" / ")}`
            : ""}
        </p>
        <div className="card-tags">
          {work.tags.slice(0, 3).map((tag) => (
            <Link key={tag} href={`/works?tag=${encodeURIComponent(tag)}`} className="tag-link">
              #{tag}
            </Link>
          ))}
          {work.tags.length > 3 ? <span className="tag-more">+{work.tags.length - 3}</span> : null}
        </div>
        <div className="card-foot">
          <span className="card-plays">
            <Headphones size={14} />
            {formatPlayCount(work.playCount)} 次收听
          </span>
          <span className="card-date">{work.publishedAt ? formatDate(work.publishedAt).slice(5) : ""}</span>
          <Link href={`/works/${work.id}`} className="card-enter" aria-label={`查看 ${work.title}`}>
            详情
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}
