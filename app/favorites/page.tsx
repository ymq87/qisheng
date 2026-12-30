import type { Metadata } from "next";
import { Heart } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { WorkCard } from "@/components/work-card";
import { hasAgeConsent } from "@/lib/auth";
import { listPublicWorks } from "@/lib/catalog";
import { requireUserPage } from "@/lib/page-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "我的收藏" };

export default async function FavoritesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireUserPage("/favorites");
  const params = await searchParams;
  const rawPage = Array.isArray(params.page) ? params.page[0] : params.page;
  const page = Math.max(1, Math.floor(Number(rawPage ?? "1")) || 1);
  const ageOk = await hasAgeConsent();
  const result = await listPublicWorks({
    favoritesOnly: true,
    userId: auth.user.id,
    includeAdult: ageOk,
    pageSize: 12,
    page,
  });
  return (
    <div className="collection-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">YOUR COLLECTION</p>
          <h1>我的收藏</h1>
          <p className="page-heading-desc">把喜欢的声音留在这里。取消收藏不会删除收听进度与历史记录。</p>
        </div>
        <div className="page-heading-badge page-heading-badge--rose">
          <Heart size={19} />
          <span>
            <strong>{result.total}</strong>
            部已收藏
          </span>
        </div>
      </header>
      {result.items.length > 0 ? (
        <>
          <div className="works-grid">
            {result.items.map((work, index) => (
              <WorkCard key={work.id} work={work} priority={index < 4} />
            ))}
          </div>
          <Pagination
            page={result.page}
            pages={result.pages}
            makeHref={(p) => (p > 1 ? `/favorites?page=${p}` : "/favorites")}
          />
        </>
      ) : (
        <EmptyState
          icon={<Heart size={32} />}
          title="收藏夹还是空的"
          description="在作品卡片或详情页点一下爱心，喜欢的声景就会出现在这里。"
          action={
            <Link href="/works" className="btn btn-accent">
              去作品库逛逛
            </Link>
          }
        />
      )}
    </div>
  );
}
