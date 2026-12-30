import { ArrowRight } from "lucide-react";
import Link from "next/link";

export function SectionHeading({
  eyebrow,
  title,
  description,
  href,
  linkLabel = "查看全部",
}: {
  eyebrow: string;
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="section-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        {description ? <p className="section-heading-desc">{description}</p> : null}
      </div>
      {href ? (
        <Link href={href} className="section-heading-link">
          {linkLabel}
          <ArrowRight size={16} />
        </Link>
      ) : null}
    </div>
  );
}
