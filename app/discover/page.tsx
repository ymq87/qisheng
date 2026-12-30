import type { Metadata } from "next";
import { ArrowUpRight, Compass, Feather, Hash, Mic2, UsersRound } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { getCatalogStats, getDiscoverData } from "@/lib/catalog";
import { getPageAuth } from "@/lib/page-auth";
import { formatLongDuration, formatPlayCount } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "声音图鉴",
  description: "按标签、创作者与演职员浏览栖声的全部声音作品。",
};

export default async function DiscoverPage() {
  const { ageOk } = await getPageAuth();
  const [data, stats] = await Promise.all([getDiscoverData(ageOk), getCatalogStats(ageOk)]);
  const isEmpty = data.tags.length === 0 && data.creators.length === 0 && data.performers.length === 0;
  return (
    <div className="discover-page">
      <header className="page-heading page-heading--discover">
        <div>
          <p className="eyebrow">EXPLORE BY MOOD & VOICE</p>
          <h1>声音图鉴</h1>
          <p className="page-heading-desc">
            不知道从哪一部开始？可以先挑一个主题、一位创作者，或者一个你信任的声音。
          </p>
        </div>
        <div className="discover-stats">
          <div>
            <strong>{stats.works}</strong>
            <span>部作品</span>
          </div>
          <div>
            <strong>{data.creators.length}</strong>
            <span>位创作者</span>
          </div>
          <div>
            <strong>{stats.duration > 0 ? formatLongDuration(stats.duration).replace(" ", "") : "0 秒"}</strong>
            <span>声音时长</span>
          </div>
        </div>
      </header>

      {isEmpty ? (
        <EmptyState
          icon={<Compass size={32} />}
          title="图鉴正在等待新的名字"
          description="当站长发布作品并填写标签与演职员后，这里会自动整理出声音的索引。"
          action={
            <Link href="/works" className="btn btn-accent">
              去作品库看看
            </Link>
          }
        />
      ) : (
        <div className="discover-layout">
          <section className="discover-panel discover-panel--tags">
            <div className="discover-panel-head">
              <span className="discover-panel-icon">
                <Hash size={19} />
              </span>
              <div>
                <p className="eyebrow">TAGS & THEMES</p>
                <h2>按主题与情绪</h2>
              </div>
            </div>
            <div className="discover-tag-cloud">
              {data.tags.map((tag, index) => (
                <Link
                  key={tag.name}
                  href={`/works?tag=${encodeURIComponent(tag.name)}`}
                  className={`discover-tag discover-tag--size-${(index % 3) + 1}`}
                >
                  <span>#</span>
                  {tag.name}
                  <small>{tag.works} 部</small>
                </Link>
              ))}
            </div>
          </section>

          <div className="discover-columns">
            <section className="discover-panel">
              <div className="discover-panel-head">
                <span className="discover-panel-icon discover-panel-icon--sage">
                  <UsersRound size={19} />
                </span>
                <div>
                  <p className="eyebrow">CREATORS & CIRCLES</p>
                  <h2>创作者与社团</h2>
                </div>
              </div>
              <div className="discover-list">
                {data.creators.map((creator, index) => (
                  <Link
                    key={creator.name}
                    href={`/works?creator=${encodeURIComponent(creator.name)}`}
                    className="discover-row"
                  >
                    <span className="discover-rank">{String(index + 1).padStart(2, "0")}</span>
                    <span className="discover-row-text">
                      <strong>{creator.name}</strong>
                      <small>
                        {creator.works} 部作品 · {formatPlayCount(creator.plays)} 次收听
                      </small>
                    </span>
                    <ArrowUpRight size={17} />
                  </Link>
                ))}
              </div>
            </section>

            <section className="discover-panel">
              <div className="discover-panel-head">
                <span className="discover-panel-icon discover-panel-icon--gold">
                  <Mic2 size={19} />
                </span>
                <div>
                  <p className="eyebrow">VOICES & PERFORMERS</p>
                  <h2>参演与拟音</h2>
                </div>
              </div>
              <div className="discover-performer-grid">
                {data.performers.map((person) => (
                  <Link
                    key={person.name}
                    href={`/works?performer=${encodeURIComponent(person.name)}`}
                    className="discover-performer"
                  >
                    <span className="performer-avatar">
                      <Feather size={17} />
                    </span>
                    <span>
                      <strong>{person.name}</strong>
                      <small>{person.works} 部参与作品</small>
                    </span>
                  </Link>
                ))}
              </div>
              <p className="discover-footnote">每一位创作者与参演者都来自作品档案；点击名字即可查看相关作品。</p>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
