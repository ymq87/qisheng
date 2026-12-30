import { ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireAdminPage } from "@/lib/page-auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdminPage("/admin");
  return (
    <div className="admin-area">
      <div className="admin-topline">
        <div className="admin-title">
          <span className="admin-shield" aria-hidden="true">
            <ShieldCheck size={23} />
          </span>
          <div>
            <p className="eyebrow">CONTROL ROOM</p>
            <h1>管理员工作台</h1>
          </div>
        </div>
        <AdminNav />
      </div>
      {children}
    </div>
  );
}
