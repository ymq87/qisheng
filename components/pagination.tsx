import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { cx } from "@/lib/utils";

function pageItems(page: number, pages: number) {
  const items: Array<number | "ellipsis"> = [];
  if (pages <= 7) {
    for (let i = 1; i <= pages; i += 1) items.push(i);
    return items;
  }
  items.push(1);
  if (page > 4) items.push("ellipsis");
  const start = Math.max(2, page - 1);
  const end = Math.min(pages - 1, page + 1);
  for (let i = start; i <= end; i += 1) items.push(i);
  if (page < pages - 3) items.push("ellipsis");
  items.push(pages);
  return items;
}

export function Pagination({
  page,
  pages,
  makeHref,
}: {
  page: number;
  pages: number;
  makeHref: (page: number) => string;
}) {
  if (pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="分页">
      {page > 1 ? (
        <Link href={makeHref(page - 1)} className="pagination-btn" aria-label="上一页">
          <ChevronLeft size={18} />
        </Link>
      ) : (
        <span className="pagination-btn is-disabled" aria-hidden="true">
          <ChevronLeft size={18} />
        </span>
      )}
      {pageItems(page, pages).map((item, index) =>
        item === "ellipsis" ? (
          <span key={`ellipsis-${index}`} className="pagination-ellipsis">
            …
          </span>
        ) : (
          <Link
            key={item}
            href={makeHref(item)}
            className={cx("pagination-btn", item === page && "is-active")}
            aria-current={item === page ? "page" : undefined}
          >
            {item}
          </Link>
        ),
      )}
      {page < pages ? (
        <Link href={makeHref(page + 1)} className="pagination-btn" aria-label="下一页">
          <ChevronRight size={18} />
        </Link>
      ) : (
        <span className="pagination-btn is-disabled" aria-hidden="true">
          <ChevronRight size={18} />
        </span>
      )}
    </nav>
  );
}
