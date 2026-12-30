"use client";

import { LoaderCircle, Search, UserCog } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useToast } from "@/components/toast-provider";
import type { AdminUserRow } from "@/lib/users";
import { cx, formatDate, getInitials } from "@/lib/utils";

export function AdminUsersTable({
  users,
  currentUserId,
  query,
}: {
  users: AdminUserRow[];
  currentUserId: string;
  query: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const update = async (
    target: AdminUserRow,
    patch: { role?: "user" | "admin"; status?: "active" | "suspended" },
    confirmText: string,
  ) => {
    if (pendingKey) return;
    if (!window.confirm(confirmText)) return;
    const key = `${target.id}:${Object.keys(patch)[0]}`;
    setPendingKey(key);
    try {
      const response = await fetch(`/api/admin/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        toast(data?.error?.message ?? "操作失败，请稍后再试", "error");
        return;
      }
      toast("用户资料已更新", "success");
      router.refresh();
    } catch {
      toast("网络异常，操作没有完成", "error");
    } finally {
      setPendingKey(null);
    }
  };

  return (
    <>
      <form action="/admin/users" className="admin-users-search" role="search">
        <Search size={18} />
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="搜索昵称或邮箱…"
          aria-label="搜索用户"
        />
        <button type="submit" className="btn btn-dark btn-sm">
          搜索
        </button>
        {query ? (
          <a href="/admin/users" className="btn btn-ghost btn-sm">
            清空
          </a>
        ) : null}
      </form>
      {users.length > 0 ? (
        <div className="admin-table-wrap">
          <table className="admin-table admin-users-table">
            <thead>
              <tr>
                <th>用户</th>
                <th>角色</th>
                <th>状态</th>
                <th>收藏</th>
                <th>有效会话</th>
                <th>注册时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {users.map((item) => {
                const isSelf = item.id === currentUserId;
                const rolePending = pendingKey === `${item.id}:role`;
                const statusPending = pendingKey === `${item.id}:status`;
                return (
                  <tr key={item.id} className={cx(isSelf && "is-self")}>
                    <td>
                      <div className="admin-user-cell">
                        <span className="avatar avatar--small">{getInitials(item.displayName)}</span>
                        <span>
                          <strong>
                            {item.displayName}
                            {isSelf ? <small className="admin-self-tag">当前账号</small> : null}
                          </strong>
                          <small>{item.email}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={cx("role-pill", item.role === "admin" && "role-pill--admin")}>
                        {item.role === "admin" ? "管理员" : "普通用户"}
                      </span>
                    </td>
                    <td>
                      <span className={cx("user-status", item.status === "suspended" && "is-suspended")}>
                        <i />
                        {item.status === "suspended" ? "已暂停" : "正常"}
                      </span>
                    </td>
                    <td>{item.favoriteCount}</td>
                    <td>{item.activeSessions}</td>
                    <td>{formatDate(item.createdAt)}</td>
                    <td>
                      {isSelf ? (
                        <span className="admin-row-selfnote">请在个人中心修改自身资料</span>
                      ) : (
                        <div className="admin-row-actions">
                          <button
                            type="button"
                            className="admin-row-action"
                            disabled={Boolean(pendingKey)}
                            onClick={() =>
                              update(
                                item,
                                { role: item.role === "admin" ? "user" : "admin" },
                                item.role === "admin"
                                  ? `确定将 ${item.displayName} 降为普通用户吗？对方将立即失去后台访问权限。`
                                  : `确定将 ${item.displayName} 设为管理员吗？管理员可以发布、编辑、删除作品并管理用户。`,
                              )
                            }
                          >
                            {rolePending ? <LoaderCircle size={15} className="spin" /> : <UserCog size={15} />}
                            {item.role === "admin" ? "降为听众" : "设为管理员"}
                          </button>
                          <button
                            type="button"
                            className={cx("admin-row-action", item.status === "active" && "admin-row-action--danger")}
                            disabled={Boolean(pendingKey)}
                            onClick={() =>
                              update(
                                item,
                                { status: item.status === "active" ? "suspended" : "active" },
                                item.status === "active"
                                  ? `确定暂停 ${item.displayName} 的账号吗？其所有登录会话会立即失效，并且无法播放。`
                                  : `确定恢复 ${item.displayName} 的账号吗？`,
                              )
                            }
                          >
                            {statusPending ? <LoaderCircle size={15} className="spin" /> : null}
                            {item.status === "active" ? "暂停账号" : "恢复账号"}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty-state">
          <UserCog size={34} />
          <h3>没有匹配的用户</h3>
          <p>{query ? `没有找到包含“${query}”的昵称或邮箱。` : "目前没有注册用户。"}</p>
          {query ? (
            <a href="/admin/users" className="btn btn-outline">
              清空搜索
            </a>
          ) : null}
        </div>
      )}
    </>
  );
}
