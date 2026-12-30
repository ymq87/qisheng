import type { Metadata } from "next";
import { Clock3, Disc3, Headphones, Heart, Pencil, Waves } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AgeGate } from "@/components/age-gate";
import { FavoriteButton } from "@/components/favorite-button";
import { ShareButton } from "@/components/share-button";
import { PlayAllButton, WorkTrackList } from "@/components/work-track-list";
import { buildWorkQueue } from "@/components/player-queue";
import { getPublicWork } from "@/lib/catalog";
import { getPageAuth } from "@/lib/page-auth";
import {
  formatDateTime,
  formatDuration,
  formatLongDuration,
  formatPlayCount,
  languageLabel,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const work = await getPublicWork(id, { includeAdult: true });
  if (!work) return { title: "作品不存在" };
  return {
    title: work.title,
    description: work.description.slice(0, 140) || `${work.circle} 的声景作品，共 ${work.trackCount} 首音轨。`,
    robots: work.maturity === "adult" ? { index: false, follow: false } : undefined,
    openGraph: {
      title: `${work.title} · 栖声`,
      description: `${work.circle} · ${work.trackCount} 首音轨 · ${formatLongDuration(work.totalDuration)}`,
      images: work.coverUrl ? [{ url: work.coverUrl }] : undefined,
    },
  };
}

export default async function WorkDetailPage({ params }: Props) {
  const { id } = await params;
  const { auth, ageOk } = await getPageAuth();
  const work = await getPublicWork(id, { userId: auth?.user.id ?? null, includeAdult: true });
  if (!work) notFound();

  if (work.maturity === "adult" && !ageOk) {
    return (
      <AgeGate
        title={work.title}
        creator={work.circle}
        coverUrl={work.coverUrl}
        workId={work.id}
      />
    );
  }

  const queue = buildWorkQueue(work);
  const paragraphs = work.description.split(/\n+/).map((part) => part.trim()).filter(Boolean);
  const isNew = Boolean(work.publishedAt && Date.now() - work.publishedAt < 8 * 86_400_000);
  const hasProgress = Object.values(work.progress).some((value) => value > 1);

  return (
    <div className="detail-page">
      <nav className="breadcrumb" aria-label="面包屑导航">
        <Link href="/works">作品库</Link>
        <span>/</span>
        {work.tags[0] ? (
          <>
            <Link href={`/works?tag=${encodeURIComponent(work.tags[0])}`}>#{work.tags[0]}</Link>
            <span>/</span>
          </>
        ) : null}
        <span className="breadcrumb-current">{work.title}</span>
      </nav>

      <section className="work-hero">
        <div className="work-cover-panel">
          {work.coverUrl ? (
            <img src={work.coverUrl} alt={`${work.title} 封面`} className="work-cover" />
          ) : (
            <div className="work-cover work-cover--placeholder">
              <Disc3 size={72} />
            </div>
          )}
        </div>

        <div className="work-info">
          <div className="work-meta-line">
            <span className="work-code">{work.id}</span>
            <span className="meta-separator" />
            <span>{languageLabel(work.language)}</span>
            <span className="meta-separator" />
            {isNew ? <span className="meta-new">NEW · 新上架</span> : <span>{work.maturity === "adult" ? "成人向作品" : "全年龄声景"}</span>}
            {work.isFeatured ? <span className="meta-picked">编辑精选</span> : null}
          </div>
          <h1 className="work-title">{work.title}</h1>
          <p className="work-creator">
            <Link href={`/works?creator=${encodeURIComponent(work.circle)}`}>{work.circle}</Link>
            {work.performers.filter((person) => person !== work.circle).length > 0 ? (
              <>
                <span>/</span>
                {work.performers
                  .filter((person) => person !== work.circle)
                  .map((person) => (
                  <Link key={person} href={`/works?performer=${encodeURIComponent(person)}`}>
                    {person}
                  </Link>
                ))}
              </>
            ) : null}
          </p>
          {paragraphs[0] ? <p className="work-excerpt">{paragraphs[0]}</p> : null}
          {work.tags.length > 0 ? (
            <div className="work-tags">
              {work.tags.map((tag) => (
                <Link key={tag} href={`/works?tag=${encodeURIComponent(tag)}`} className="work-tag">
                  <span>#</span>
                  {tag}
                </Link>
              ))}
            </div>
          ) : null}

          <div className="work-stats-grid">
            <div>
              <span>音轨</span>
              <strong>{work.trackCount} 首</strong>
            </div>
            <div>
              <span>总时长</span>
              <strong>{formatLongDuration(work.totalDuration)}</strong>
            </div>
            <div>
              <span>收听</span>
              <strong>{formatPlayCount(work.playCount)}</strong>
            </div>
            <div>
              <span>收藏</span>
              <strong>{formatPlayCount(work.favoriteCount)}</strong>
            </div>
          </div>

          <div className="work-actions">
            <PlayAllButton queue={queue} label={hasProgress ? "继续收听" : "播放全部"} />
            <FavoriteButton
              workId={work.id}
              initialFavorited={work.isFavorited}
              initialCount={work.favoriteCount}
              variant="button"
            />
            <ShareButton />
            {auth?.user.role === "admin" ? (
              <Link href={`/admin/works/${work.id}`} className="btn btn-ghost">
                <Pencil size={17} />
                编辑作品
              </Link>
            ) : null}
          </div>
          <p className="work-action-note">
            <Headphones size={15} />
            {auth
              ? hasProgress
                ? "已为你记住上次的进度；点击音轨即可从断点继续。"
                : "点击播放后，播放器会停在页面底部，切换页面也不会中断。"
              : "登录后即可串流收听；普通账号可收藏与同步进度，发布权限仅属于管理员。"}
          </p>
        </div>
      </section>

      <div className="detail-layout">
        <div className="detail-main">
          <div className="detail-main-head">
            <div>
              <p className="eyebrow">TRACK LIST</p>
              <h2>音轨目录</h2>
            </div>
            <p>点击任意音轨开始播放，当前音轨会高亮显示。</p>
          </div>
          <WorkTrackList queue={queue} workId={work.id} />
        </div>

        <aside className="detail-aside">
          {paragraphs.length > 0 ? (
            <section className="detail-card">
              <p className="eyebrow">ABOUT THIS SOUNDSCAPE</p>
              <h2>关于这部作品</h2>
              <div className="detail-description">
                {paragraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </section>
          ) : null}

          <section className="detail-card detail-card--paper">
            <p className="eyebrow">SOUND ARCHIVE</p>
            <h2>声音档案</h2>
            <dl className="archive-list">
              <div>
                <dt>作品编号</dt>
                <dd>{work.id}</dd>
              </div>
              <div>
                <dt>创作者 / 社团</dt>
                <dd>
                  <Link href={`/works?creator=${encodeURIComponent(work.circle)}`}>{work.circle}</Link>
                </dd>
              </div>
              <div>
                <dt>参演 / 拟音</dt>
                <dd>{work.performers.length > 0 ? work.performers.join("、") : "—"}</dd>
              </div>
              <div>
                <dt>语言</dt>
                <dd>{languageLabel(work.language)}</dd>
              </div>
              <div>
                <dt>内容分级</dt>
                <dd>{work.maturity === "adult" ? "18+ 成人向" : "全年龄"}</dd>
              </div>
              <div>
                <dt>首次上架</dt>
                <dd>{work.publishedAt ? formatDateTime(work.publishedAt) : "—"}</dd>
              </div>
              <div>
                <dt>最近更新</dt>
                <dd>{formatDateTime(work.updatedAt)}</dd>
              </div>
              <div>
                <dt>音轨累计</dt>
                <dd>{formatDuration(work.totalDuration)}</dd>
              </div>
            </dl>
          </section>

          <section className="detail-card detail-card--tip">
            <span className="detail-tip-icon">
              <Waves size={19} />
            </span>
            <div>
              <h3>收听小贴士</h3>
              <p>
                底部播放器支持倍速、单曲 / 列表循环、睡眠定时与播放队列。戴上耳机，把音量调到舒服的位置，剩下的交给声音。
              </p>
              <p className="detail-tip-meta">
                <Clock3 size={13} />
                免费额度内每日可听时长由站长统一设置
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
