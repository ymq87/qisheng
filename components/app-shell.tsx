"use client";

import {
  AudioLines,
  Clock3,
  Compass,
  Heart,
  LayoutDashboard,
  LibraryBig,
  LogIn,
  Menu,
  Radio,
  Search,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { AuthUser } from "@/lib/auth";
import { cx, getInitials } from "@/lib/utils";
import { PlayerBar } from "./player-bar";

const EXPLORE_LINKS = [
  { href: "/", label: "发现", icon: Compass },
  { href: "/works", label: "作品库", icon: LibraryBig },
  { href: "/discover", label: "声音图鉴", icon: Radio },
];

const MINE_LINKS = [
  { href: "/favorites", label: "我的收藏", icon: Heart },
  { href: "/history", label: "最近收听", icon: Clock3 },
];

export function AppShell({
  user,
  registrationEnabled,
  children,
}: {
  user: AuthUser | null;
  registrationEnabled: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [sidebarOpen]);

  const isAuthPage = pathname === "/login" || pathname === "/register";
  if (isAuthPage) return <>{children}</>;

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const mineLinks = user ? MINE_LINKS : [];

  return (
    <div className="app-frame">
      <a href="#main-content" className="skip-link">
        跳到主要内容
      </a>
      <aside id="app-sidebar" className={cx("sidebar", sidebarOpen && "is-open")} aria-label="侧边导航">
        <div className="sidebar-head">
          <Link href="/" className="brand" aria-label="栖声首页">
            <span className="brand-mark">
              <AudioLines size={22} />
            </span>
            <span className="brand-text">
              <strong>栖声</strong>
              <small>QISHENG</small>
            </span>
          </Link>
          <button
            type="button"
            className="icon-button sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="关闭导航"
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-scroll">
          <p className="sidebar-label">探索</p>
          <nav className="sidebar-nav" aria-label="探索">
            {EXPLORE_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cx("nav-link", isActive(item.href) && "is-active")}
                  aria-current={isActive(item.href) ? "page" : undefined}
                >
                  <Icon size={19} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <p className="sidebar-label sidebar-label--spaced">我的声音</p>
          {user ? (
            <nav className="sidebar-nav" aria-label="我的声音">
              {mineLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cx("nav-link", isActive(item.href) && "is-active")}
                    aria-current={isActive(item.href) ? "page" : undefined}
                  >
                    <Icon size={19} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          ) : (
            <Link href="/login" className="sidebar-login-card">
              <span className="sidebar-login-icon">
                <LogIn size={18} />
              </span>
              <span>
                <strong>登录后收听</strong>
                <small>收藏作品，同步收听进度</small>
              </span>
            </Link>
          )}

          {user?.role === "admin" ? (
            <>
              <p className="sidebar-label sidebar-label--spaced">站长</p>
              <nav className="sidebar-nav" aria-label="站长">
                <Link
                  href="/admin"
                  className={cx("nav-link nav-link--admin", isActive("/admin") && "is-active")}
                  aria-current={isActive("/admin") ? "page" : undefined}
                >
                  <LayoutDashboard size={19} />
                  <span>管理后台</span>
                  <ShieldCheck size={15} className="nav-link-trail" />
                </Link>
              </nav>
            </>
          ) : null}

          <div className="sidebar-note">
            <span>今日耳语</span>
            <p>“把耳朵借给风，把今天留在门外。”</p>
          </div>
        </div>

        <div className="sidebar-footer">
          {user ? (
            <Link href="/account" className="sidebar-user">
              <span className="avatar">{getInitials(user.displayName)}</span>
              <span className="sidebar-user-text">
                <strong>{user.displayName}</strong>
                <small>{user.role === "admin" ? "站长 · 管理员" : "普通听众"}</small>
              </span>
              <span className="sidebar-user-arrow">→</span>
            </Link>
          ) : (
            <div className="sidebar-guest">
              <p>把喜欢的声景留在这里。</p>
              <div className="sidebar-guest-actions">
                <Link href="/login" className="btn btn-light btn-sm">
                  登录
                </Link>
                {registrationEnabled ? (
                  <Link href="/register" className="btn btn-outline-light btn-sm">
                    注册
                  </Link>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </aside>

      {sidebarOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="关闭导航"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-button menu-button"
              onClick={() => setSidebarOpen(true)}
              aria-label="打开导航"
              aria-controls="app-sidebar"
              aria-expanded={sidebarOpen}
            >
              <Menu size={22} />
            </button>
            <Link href="/" className="topbar-mobile-brand">
              <span className="brand-mark brand-mark--small">
                <AudioLines size={18} />
              </span>
              <strong>栖声</strong>
            </Link>
          </div>
          <form action="/works" className="top-search" role="search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              name="q"
              placeholder="搜索作品、创作者、标签…"
              aria-label="搜索作品"
              autoComplete="off"
            />
            <span className="top-search-key">Enter</span>
          </form>
          <div className="top-actions">
            {user ? (
              <>
                <Link
                  href="/favorites"
                  className="icon-button top-action-optional"
                  title="我的收藏"
                  aria-label="我的收藏"
                >
                  <Heart size={19} />
                </Link>
                {user.role === "admin" ? (
                  <Link
                    href="/admin"
                    className="icon-button top-admin-link top-action-optional"
                    title="管理后台"
                    aria-label="管理后台"
                  >
                    <ShieldCheck size={19} />
                  </Link>
                ) : null}
                <Link href="/account" className="top-user" title="个人中心">
                  <span className="avatar avatar--small">{getInitials(user.displayName)}</span>
                  <span className="top-user-name">{user.displayName}</span>
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className="btn btn-ghost btn-sm top-login-link">
                  登录
                </Link>
                {registrationEnabled ? (
                  <Link href="/register" className="btn btn-dark btn-sm top-register-link">
                    注册
                  </Link>
                ) : null}
              </>
            )}
          </div>
        </header>

        <main id="main-content" className="page-content">
          {children}
        </main>

        <footer className="site-footer">
          <div className="site-footer-brand">
            <span className="brand-mark brand-mark--small">
              <AudioLines size={17} />
            </span>
            <div>
              <strong>栖声 QISHENG</strong>
              <p>给每一种情绪，留一处安静的声音居所。</p>
            </div>
          </div>
          <div className="site-footer-note">
            <p>演示声景为原创合成样带，仅用于展示。请只上传你拥有权利或已获授权的内容。</p>
            <p>© 2026 栖声 · Built for Render + Filebase + Turso</p>
          </div>
        </footer>
      </div>

      <nav className="mobile-nav" aria-label="移动端导航">
        {[
          { href: "/", label: "发现", icon: Compass },
          { href: "/works", label: "作品库", icon: LibraryBig },
          {
            href: user ? "/favorites" : "/login?next=%2Ffavorites",
            label: "收藏",
            icon: Heart,
          },
          {
            href: user ? "/account" : "/login",
            label: user ? "我的" : "登录",
            icon: user ? UserRound : LogIn,
          },
        ].map((item) => {
          const Icon = item.icon;
          const href = item.href.split("?")[0];
          const active = isActive(href);
          return (
            <Link key={item.label} href={item.href} className={cx("mobile-nav-link", active && "is-active")}>
              <Icon size={20} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <PlayerBar />
    </div>
  );
}
