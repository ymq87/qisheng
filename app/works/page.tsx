import type { Metadata } from "next";
import { Headphones, LibraryBig, Search, X } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { WorkCard } from "@/components/work-card";
import { listPublicWorks, type WorkSort } from "@/lib/catalog";
import { getPageAuth } from "@/lib/page-auth";
import { cx } from "@/lib/utils";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

const SORT_OPTIONS: Array<{ value: WorkSort; label: string }> = [
  { value: "latest", label: "最新上架" },
  { value: "popular", label: "最多收听" },
  { value: "favorites", label: "最多收藏" },
  { value: "longest", label: "时长最长" },
];

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const params = await searchParams;
  const q = first(params.q);
  const tag = first(params.tag);
  const creator = first(params.creator);
  const performer = first(params.performer);
  const title = q
    ? `搜索「${q.slice(0, 30)}」`
    : tag
      ? `#${tag}`
      : creator
        ? `${creator} 的作品`
        : performer
          ? `${performer} 参与的作品`
          : "作品库";
  return { title };
}

export default async function WorksPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const q = (first(params.q) ?? "").trim().slice(0, 80);
  const tag = (first(params.tag) ?? "").trim().slice(0, 40) || undefined;
  const creator = (first(params.creator) ?? "").trim().slice(0, 80) || undefined;
  const performer = (first(params.performer) ?? "").trim().slice(0, 60) || undefined;
  const sortRaw = first(params.sort);
  const sort: WorkSort = SORT_OPTIONS.some((option) => option.value === sortRaw)
    ? (sortRaw as WorkSort)
    : "latest";
  const page = Math.max(1, Math.floor(Number(first(params.page) ?? "1")) || 1);
  const featuredOnly = first(params.featured) === "1";
  const { auth, ageOk } = await getPageAuth();
  const result = await listPublicWorks({
    q: q || undefined,
    tag,
    creator,
    performer,
    sort,
    page,
    pageSize: 12,
    includeAdult: ageOk,
    userId: auth?.user.id ?? null,
    featuredOnly,
  });

  const buildHref = (overrides: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const values: Record<string, string | undefined> = {
      q: q || undefined,
      tag,
      creator,
      performer,
      sort: sort === "latest" ? undefined : sort,
      featured: featuredOnly ? "1" : undefined,
      ...overrides,
    };
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
    }
    const query = next.toString();
    return query ? `/works?${query}` : "/works";
  };

  const hasFilters = Boolean(q || tag || creator || performer || featuredOnly);
  const activeFilterChips = [
    q ? { label: `关键词：${q}`, clear: buildHref({ q: undefined, page: undefined }) } : null,
    tag ? { label: `标签：#${tag}`, clear: buildHref({ tag: undefined, page: undefined }) } : null,
    creator ? { label: `创作者：${creator}`, clear: buildHref({ creator: undefined, page: undefined }) } : null,
    performer ? { label: `演职员：${performer}`, clear: buildHref({ performer: undefined, page: undefined }) } : null,
    featuredOnly ? { label: "仅看编辑精选", clear: buildHref({ featured: undefined, page: undefined }) } : null,
  ].filter((item): item is { label: string; clear: string } => Boolean(item));

  return (
    <div className="works-page">
      <header className="page-heading page-heading--library">
        <div>
          <p className="eyebrow">THE SOUND LIBRARY</p>
          <h1>作品库</h1>
          <p className="page-heading-desc">
            按主题、创作者或此刻的心情，慢慢挑一部作品。每一部都附带完整音轨目录，登录后即可串流收听。
          </p>
        </div>
        <div className="page-heading-badge">
          <LibraryBig size={20} />
          <span>
            <strong>{result.total}</strong>
            部作品
          </span>
        </div>
      </header>

      <section className="library-toolbar" aria-label="筛选作品">
        <form action="/works" className="library-search" role="search">
          {tag ? <input type="hidden" name="tag" value={tag} /> : null}
          {creator ? <input type="hidden" name="creator" value={creator} /> : null}
          {performer ? <input type="hidden" name="performer" value={performer} /> : null}
          {sort !== "latest" ? <input type="hidden" name="sort" value={sort} /> : null}
          {featuredOnly ? <input type="hidden" name="featured" value="1" /> : null}
          <Search size={19} aria-hidden="true" />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="搜索标题、创作者、标签或简介…"
            aria-label="搜索作品"
          />
          <button type="submit" className="btn btn-dark btn-sm">
            搜索
          </button>
        </form>
        <div className="library-sorts" role="navigation" aria-label="排序方式">
          {SORT_OPTIONS.map((option) => (
            <Link
              key={option.value}
              href={buildHref({ sort: option.value === "latest" ? undefined : option.value, page: undefined })}
              className={cx("sort-chip", sort === option.value && "is-active")}
              aria-current={sort === option.value ? "true" : undefined}
            >
              {option.label}
            </Link>
          ))}
        </div>
      </section>

      {activeFilterChips.length > 0 ? (
        <div className="active-filters">
          <span>当前筛选</span>
          {activeFilterChips.map((chip) => (
            <Link key={chip.label} href={chip.clear} className="active-filter-chip">
              {chip.label}
              <X size={13} />
            </Link>
          ))}
          <Link href="/works" className="active-filter-clear">
            清空全部
          </Link>
        </div>
      ) : null}

      {result.items.length > 0 ? (
        <>
          <div className="library-result-line">
            <span>
              {hasFilters ? "找到" : "馆藏共有"} <strong>{result.total}</strong> 部作品
            </span>
            <span>
              第 {result.page} / {result.pages} 页
            </span>
          </div>
          <div className="works-grid">
            {result.items.map((work, index) => (
              <WorkCard key={work.id} work={work} priority={index < 4} />
            ))}
          </div>
          <Pagination page={result.page} pages={result.pages} makeHref={(p) => buildHref({ page: p > 1 ? String(p) : undefined })} />
        </>
      ) : (
        <EmptyState
          icon={<Headphones size={32} />}
          title={hasFilters ? "没有找到符合条件的作品" : "作品馆还是空的"}
          description={
            hasFilters
              ? "换一个关键词，或清空筛选看看全部馆藏。"
              : auth?.user.role === "admin"
                ? "你可以进入管理后台上传第一部作品。"
                : "站长还没有发布作品，稍后再来看看吧。"
          }
          action={
            hasFilters ? (
              <Link href="/works" className="btn btn-dark">
                清空筛选
              </Link>
            ) : auth?.user.role === "admin" ? (
              <Link href="/admin/works/new" className="btn btn-accent">
                新建作品
              </Link>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
