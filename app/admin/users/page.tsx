import { ShieldCheck, UsersRound } from "lucide-react";
import Link from "next/link";
import { AdminUsersTable } from "@/components/admin/admin-users-table";
import { requireAdminPage } from "@/lib/page-auth";
import { listAdminUsers } from "@/lib/users";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireAdminPage("/admin/users");
  const params = await searchParams;
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (raw ?? "").trim().slice(0, 80);
  const users = await listAdminUsers(query);
  const admins = users.filter((item) => item.role === "admin").length;
  const suspended = users.filter((item) => item.status === "suspended").length;
  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">USER & ROLE MANAGEMENT</p>
          <h2>用户管理</h2>
          <p>这里是听众与管理员之间的权限边界。暂停账号会立即注销其全部会话；降级管理员会立即失去后台权限。</p>
        </div>
        <Link href="/admin/settings" className="btn btn-outline">
          <ShieldCheck size={18} />
          注册开关与额度
        </Link>
      </div>
      <div className="admin-mini-summary">
        <span>
          <UsersRound size={16} /> 当前列表 {users.length} 位
        </span>
        <span>管理员 {admins} 位</span>
        <span>已暂停 {suspended} 位</span>
        <span>至少保留一名可用管理员</span>
      </div>
      <AdminUsersTable users={users} currentUserId={user.id} query={query} />
    </div>
  );
}
