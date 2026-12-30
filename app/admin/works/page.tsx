import { FolderPlus, LibraryBig } from "lucide-react";
import Link from "next/link";
import { AdminWorksTable } from "@/components/admin/admin-works-table";
import { listAdminWorks } from "@/lib/admin";
import { requireAdminPage } from "@/lib/page-auth";

export const dynamic = "force-dynamic";

export default async function AdminWorksPage() {
  await requireAdminPage("/admin/works");
  const works = await listAdminWorks();
  const published = works.filter((work) => work.status === "published").length;
  const drafts = works.length - published;
  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">WORK MANAGEMENT</p>
          <h2>作品管理</h2>
          <p>新建、编辑、上下架与删除作品。未发布的草稿不会出现在公开页面，也不能被播放。</p>
        </div>
        <Link href="/admin/works/new" className="btn btn-accent">
          <FolderPlus size={18} />
          新建作品
        </Link>
      </div>
      <div className="admin-mini-summary">
        <span>
          <LibraryBig size={16} /> 共 {works.length} 部
        </span>
        <span>已发布 {published}</span>
        <span>草稿 {drafts}</span>
        <span>提示：删除作品会同步清理 Filebase 上的封面与音频对象。</span>
      </div>
      {works.length > 0 ? (
        <AdminWorksTable works={works} />
      ) : (
        <div className="admin-empty-state">
          <LibraryBig size={34} />
          <h3>还没有作品</h3>
          <p>从一部原创声景开始，或在设置中检查 SEED_DEMO 是否关闭。</p>
          <Link href="/admin/works/new" className="btn btn-accent">
            新建第一部作品
          </Link>
        </div>
      )}
    </div>
  );
}
