"use client";

import { Eye, Pencil, Star } from "lucide-react";
import Link from "next/link";
import type { AdminWorkListItem } from "@/lib/admin";
import { formatDateTime, formatDuration, formatPlayCount } from "@/lib/utils";
import { DeleteWorkButton } from "./admin-work-actions";

export function AdminWorksTable({ works }: { works: AdminWorkListItem[] }) {
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th>作品</th>
            <th>状态</th>
            <th>音轨 / 时长</th>
            <th>收听 / 收藏</th>
            <th>最近更新</th>
            <th className="admin-table-actions-head">操作</th>
          </tr>
        </thead>
        <tbody>
          {works.map((work) => (
            <tr key={work.id}>
              <td>
                <div className="admin-work-cell">
                  {work.coverUrl ? (
                    <img src={work.coverUrl} alt="" className="admin-work-thumb" />
                  ) : (
                    <span className="admin-work-thumb admin-work-thumb--empty" />
                  )}
                  <span className="admin-work-text">
                    <Link href={`/admin/works/${work.id}`}>
                      <strong>{work.title}</strong>
                    </Link>
                    <small>
                      {work.id} · {work.circle}
                    </small>
                    <span className="admin-cell-badges">
                      {work.isFeatured ? (
                        <span className="admin-mini-badge admin-mini-badge--gold">
                          <Star size={11} fill="currentColor" /> 精选
                        </span>
                      ) : null}
                      {work.maturity === "adult" ? <span className="admin-mini-badge admin-mini-badge--red">18+</span> : null}
                    </span>
                  </span>
                </div>
              </td>
              <td>
                <span className={`status-pill status-pill--${work.status}`}>
                  {work.status === "published" ? "已发布" : "草稿"}
                </span>
              </td>
              <td>
                <strong>{work.trackCount} 首</strong>
                <small className="admin-cell-sub">{formatDuration(work.totalDuration)}</small>
              </td>
              <td>
                <strong>{formatPlayCount(work.playCount)}</strong>
                <small className="admin-cell-sub">收藏 {formatPlayCount(work.favoriteCount)}</small>
              </td>
              <td>
                <span className="admin-cell-sub">{formatDateTime(work.updatedAt)}</span>
              </td>
              <td>
                <div className="admin-row-actions">
                  {work.status === "published" ? (
                    <Link href={`/works/${work.id}`} className="admin-row-action" target="_blank" rel="noreferrer" title="查看公开页">
                      <Eye size={15} />
                      查看
                    </Link>
                  ) : null}
                  <Link href={`/admin/works/${work.id}`} className="admin-row-action">
                    <Pencil size={15} />
                    编辑
                  </Link>
                  <DeleteWorkButton workId={work.id} workTitle={work.title} compact />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
