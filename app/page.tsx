import type { Metadata } from "next";
import { ArrowRight, Disc3, Headphones, Play, Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { SectionHeading } from "@/components/section-heading";
import { WorkCard } from "@/components/work-card";
import { EmptyState } from "@/components/empty-state";
import { getCatalogStats, getDiscoverData, listPublicWorks, type WorkCard as WorkCardType } from "@/lib/catalog";
import { getPageAuth } from "@/lib/page-auth";
import { formatLongDuration, formatPlayCount } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "把世界，调成你喜欢的音量",
  description:
    "发现原创声景与音声作品：雨夜慢车、潮汐与灯塔、海边的旧书店。登录即可收藏、续听和跨页面连续播放。",
};

export default async function HomePage() {
  const { auth, ageOk } = await getPageAuth();
  const userId = auth?.user.id ?? null;
  const includeAdult = ageOk;
  const [featuredResult, latestResult, popularResult, stats, discover] = await Promise.all([
    listPublicWorks({ featuredOnly: true, pageSize: 3, sort: "latest", includeAdult, userId }),
    listPublicWorks({ pageSize: 8, sort: "latest", includeAdult, userId }),
    listPublicWorks({ pageSize: 4, sort: "popular", includeAdult, userId }),
    getCatalogStats(includeAdult),
    getDiscoverData(includeAdult),
  ]);
  let featured = featuredResult.items;
  if (featured.length < 3) {
    const existing = new Set(featured.map((item) => item.id));
    for (const work of latestResult.items) {
      if (featured.length >= 3) break;
      if (!existing.has(work.id)) {
        featured = [...featured, work];
        existing.add(work.id);
      }
    }
  }
  const heroWorks = featured.slice(0, 2);
  const topTags = discover.tags.slice(0, 5);
  const tasteTags = discover.tags.slice(0, 10);

  return (
    <div className="home-page">
      <section className="hero-band">
        <div className="hero-copy">
          <p className="eyebrow eyebrow--light">
            <span className="hero-pulse" />
            ORIGINAL SOUNDSCAPES · 栖声出品
          </p>
          <h1>
            把世界，
            <br />
            调成你喜欢的<span className="hero-accent">音量。</span>
          </h1>
          <p className="hero-lead">
            从一场雨、一片潮汐，到一段只属于你的独处时光。挑一部声景作品，把耳朵交给此刻。
          </p>
          <form action="/works" className="hero-search" role="search">
            <Search size={20} aria-hidden="true" />
            <input
              type="search"
              name="q"
              placeholder="今晚，想听点什么？试试「雨夜」或「治愈」"
              aria-label="搜索作品、创作者或标签"
            />
            <button type="submit" className="btn btn-accent hero-search-btn">
              搜索声景
              <ArrowRight size={17} />
            </button>
          </form>
          {topTags.length > 0 ? (
            <div className="hero-quick">
              <span>正在流行</span>
              {topTags.map((tag) => (
                <Link key={tag.name} href={`/works?tag=${encodeURIComponent(tag.name)}`}>
                  #{tag.name}
                </Link>
              ))}
            </div>
          ) : null}
          <div className="hero-stats">
            <div>
              <strong>{stats.works}</strong>
              <span>部声景作品</span>
            </div>
            <i />
            <div>
              <strong>{stats.tracks}</strong>
              <span>首音轨</span>
            </div>
            <i />
            <div>
              <strong>{stats.creators}</strong>
              <span>位创作者</span>
            </div>
            <i />
            <div>
              <strong>{stats.duration > 0 ? formatLongDuration(stats.duration).replace(" ", "") : "0 秒"}</strong>
              <span>待你聆听</span>
            </div>
          </div>
        </div>

        <div className="hero-art">
          <div className="hero-art-glow" aria-hidden="true" />
          <div className="hero-disc" aria-hidden="true">
            <Disc3 size={210} strokeWidth={0.7} />
          </div>
          {heroWorks[0] ? (
            <Link href={`/works/${heroWorks[0].id}`} className="hero-float hero-float--one" aria-label={`查看作品：${heroWorks[0].title}`}>
              {heroWorks[0].coverUrl ? (
                <img src={heroWorks[0].coverUrl} alt={`${heroWorks[0].title} 封面`} />
              ) : (
                <span className="hero-float-placeholder">栖声</span>
              )}
              <span className="hero-float-tag">01 / ORIGINAL</span>
            </Link>
          ) : null}
          {heroWorks[1] ? (
            <Link href={`/works/${heroWorks[1].id}`} className="hero-float hero-float--two" aria-label={`查看作品：${heroWorks[1].title}`}>
              {heroWorks[1].coverUrl ? (
                <img src={heroWorks[1].coverUrl} alt={`${heroWorks[1].title} 封面`} />
              ) : (
                <span className="hero-float-placeholder">声景</span>
              )}
              <span className="hero-float-tag">02 / ORIGINAL</span>
            </Link>
          ) : null}
          {heroWorks[0] ? (
            <Link href={`/works/${heroWorks[0].id}`} className="hero-now">
              <span className="hero-now-icon">
                <Play size={16} fill="currentColor" />
              </span>
              <span>
                <small>编辑精选 · {heroWorks[0].id}</small>
                <strong>{heroWorks[0].title}</strong>
              </span>
              <span className="hero-now-eq" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
            </Link>
          ) : (
            <div className="hero-now">
              <span className="hero-now-icon">
                <Sparkles size={16} />
              </span>
              <span>
                <small>等待第一段声景</small>
                <strong>由站长发布作品</strong>
              </span>
            </div>
          )}
          <span className="hero-stamp" aria-hidden="true">
            STEREO
            <br />
            HEADPHONES
            <br />
            RECOMMENDED
          </span>
        </div>
      </section>

      {featured.length > 0 ? (
        <section className="home-section">
          <SectionHeading
            eyebrow="CURATED FOR TONIGHT"
            title="编辑精选"
            description="由站长标记的推荐作品，适合从这一段开始。"
            href="/works?featured=1"
            linkLabel="浏览全部作品"
          />
          <div className="featured-grid">
            {featured.map((work, index) => (
              <WorkCard key={work.id} work={work} variant="featured" priority={index < 2} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="home-section">
        <SectionHeading
          eyebrow="FRESHLY ADDED"
          title="新近上架"
          description="刚刚收入馆藏的声音，点开封面就能看到完整音轨目录。"
          href="/works?sort=latest"
          linkLabel="进入作品库"
        />
        {latestResult.items.length > 0 ? (
          <div className="works-grid">
            {latestResult.items.map((work, index) => (
              <WorkCard key={work.id} work={work} priority={index < 4} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Headphones size={32} />}
            title="作品馆还在等第一段声音"
            description={
              auth?.user.role === "admin"
                ? "你已经是管理员，可以进入后台创建作品、上传封面和音轨并发布。"
                : "站长还没有发布作品。稍后再来看看，或先注册一个听众账号。"
            }
            action={
              auth?.user.role === "admin" ? (
                <Link href="/admin/works/new" className="btn btn-accent">
                  去后台上传作品
                </Link>
              ) : !auth ? (
                <Link href="/register" className="btn btn-accent">
                  注册听众账号
                </Link>
              ) : undefined
            }
          />
        )}
      </section>

      {tasteTags.length > 0 ? (
        <section className="taste-strip">
          <div className="taste-copy">
            <p className="eyebrow eyebrow--light">FIND YOUR FREQUENCY</p>
            <h2>
              不知道听什么？
              <br />
              从一种心情开始。
            </h2>
            <p>让标签替你选一段声音，或者去「声音图鉴」看看全部的创作者与主题。</p>
          </div>
          <div className="taste-cloud">
            {tasteTags.map((tag, index) => (
              <Link
                key={tag.name}
                href={`/works?tag=${encodeURIComponent(tag.name)}`}
                className={`taste-chip taste-chip--${(index % 3) + 1}`}
              >
                <span>#</span>
                {tag.name}
                <small>{tag.works}</small>
              </Link>
            ))}
            <Link href="/discover" className="taste-more">
              打开声音图鉴
              <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      ) : null}

      {popularResult.items.length > 0 ? (
        <section className="home-section home-section--last">
          <SectionHeading
            eyebrow="MOST LISTENED"
            title="正在被反复播放"
            description="大家最近把它留在耳边更久一些。"
            href="/works?sort=popular"
            linkLabel="查看收听排行"
          />
          <div className="popular-strip">
            {popularResult.items.map((work: WorkCardType, index) => (
              <Link key={work.id} href={`/works/${work.id}`} className="popular-row">
                <span className="popular-rank">{String(index + 1).padStart(2, "0")}</span>
                {work.coverUrl ? <img src={work.coverUrl} alt="" className="popular-cover" /> : <span className="popular-cover" />}
                <span className="popular-info">
                  <strong>{work.title}</strong>
                  <small>
                    {work.circle} · {work.trackCount} 首音轨
                  </small>
                </span>
                <span className="popular-plays">
                  <Headphones size={15} />
                  {formatPlayCount(work.playCount)} 次收听
                </span>
                <span className="popular-arrow">
                  <ArrowRight size={17} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
