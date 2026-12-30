import { ArrowLeft, Compass, Disc3 } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="error-page">
      <div className="error-art error-art--notfound">
        <span className="error-code">404</span>
        <span className="error-icon">
          <Disc3 size={36} />
        </span>
      </div>
      <p className="eyebrow">TRACK NOT FOUND</p>
      <h1>这一段声音，暂时没有录下来。</h1>
      <p className="error-copy">
        你访问的作品可能还未发布、已经下架，或者链接写错了。回到作品馆，换一段声景继续听。
      </p>
      <div className="error-actions">
        <Link href="/works" className="btn btn-accent btn-lg">
          <Compass size={18} />
          浏览作品库
        </Link>
        <Link href="/" className="btn btn-outline btn-lg">
          <ArrowLeft size={18} />
          返回首页
        </Link>
      </div>
    </div>
  );
}
