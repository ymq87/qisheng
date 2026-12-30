import type { Metadata } from "next";
import { ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";
import Link from "next/link";

export const metadata: Metadata = { title: "无权访问" };

export default function ForbiddenPage() {
  return (
    <div className="error-page">
      <div className="error-art">
        <span className="error-code">403</span>
        <span className="error-icon">
          <LockKeyhole size={34} />
        </span>
      </div>
      <p className="eyebrow">ADMINS ONLY</p>
      <h1>这扇门只对站长开放。</h1>
      <p className="error-copy">
        当前账号是普通听众，没有访问管理后台的权限。你仍然可以浏览作品、收藏和正常收听。
      </p>
      <div className="error-actions">
        <Link href="/" className="btn btn-accent btn-lg">
          <ArrowLeft size={18} />
          返回首页
        </Link>
        <Link href="/account" className="btn btn-outline btn-lg">
          <ShieldCheck size={18} />
          查看我的账号
        </Link>
      </div>
    </div>
  );
}
