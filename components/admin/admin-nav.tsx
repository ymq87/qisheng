"use client";

import { LayoutDashboard, LibraryBig, Settings2, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/utils";

const LINKS = [
  { href: "/admin", label: "概览", icon: LayoutDashboard, exact: true },
  { href: "/admin/works", label: "作品", icon: LibraryBig },
  { href: "/admin/users", label: "用户", icon: UsersRound },
  { href: "/admin/settings", label: "额度与设置", icon: Settings2 },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="admin-nav" aria-label="后台导航">
      {LINKS.map((link) => {
        const Icon = link.icon;
        const active = link.exact
          ? pathname === link.href
          : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cx("admin-nav-link", active && "is-active")}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={17} />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
