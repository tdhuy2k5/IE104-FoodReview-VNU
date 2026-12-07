import { useCallback } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { EmptyState, ErrorState } from "../shared/ui/States";
import { Icon } from "../shared/ui/Icon";
import { Pagination } from "../shared/ui/Pagination";
import { ReviewCard } from "../features/reviews/ReviewCard";
import { positiveInt } from "../features/places/usePlaceFilters";
import { useResource } from "../shared/hooks/useResource";
import { reviewsApi } from "../features/reviews/reviewsApi";

const filters = [
  ["latest", "Mới nhất"],
  ["photos", "Có ảnh"],
  ["five", "5 sao"],
];

export function CommunityPage() {
  const { pathname, search } = useLocation();
  const [params, setParams] = useSearchParams();
  const requestedFilter = params.get("loc");
  const filter = requestedFilter === "photos" || requestedFilter === "five" ? requestedFilter : "latest";
  const page = Math.min(positiveInt(params.get("trang")), 1_000_000);
  const reviews = useResource(useCallback(
    (signal) => reviewsApi.communityReviews(page, filter, signal),
    [page, filter],
  ), true);
  const choosePage = (value) => {
    setParams({ ...(filter !== "latest" && { loc: filter }), ...(value > 1 && { trang: String(value) }) });
    document.getElementById("community-feed")?.scrollIntoView({ block: "start" });
  };

  return (
    <div className="container page-space">
      <header className="participation-hero">
        <div className="participation-hero-copy">
          <h1>Cộng đồng</h1>
          <p>Xem đánh giá của cộng đồng và chia sẻ bữa ăn của bạn quanh Làng Đại học.</p>
        </div>
        <figure id="community-hero-image" className="participation-hero-image">
          <img src="/images/participation/community.jpg" alt="Ba bạn sinh viên chibi trò chuyện bên tô bún" width="1536" height="1024" />
        </figure>
      </header>
      <div className="community-layout">
        <section id="community-feed" aria-labelledby="community-feed-title">
          <div className="community-feed-heading">
            <h2 id="community-feed-title">Đánh giá từ cộng đồng</h2>
            <div className="community-filters" role="group" aria-label="Lọc đánh giá">
              {filters.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => setParams(key === "latest" ? {} : { loc: key })}
                >{label}</button>
              ))}
            </div>
          </div>
          {reviews.loading ? (
            <p className="loading-text" role="status">Đang tải đánh giá…</p>
          ) : reviews.error ? (
            <ErrorState error={reviews.error} onRetry={reviews.retry} />
          ) : null}
          {!!reviews.data?.items.length && (
          {!!reviews.data?.items.length && (
            <div className="review-list">
              {reviews.data?.items.map((review) => (
                <ReviewCard key={`${review.id}-${review.updatedAt}`} review={review}
                  onChanged={reviews.retry} reviewLinkFrom={pathname + search} />
              ))}
            </div>
          )}
          {!reviews.loading && !reviews.error && !reviews.data?.items.length && (
          {!reviews.loading && !reviews.error && !reviews.data?.items.length && (
            <EmptyState
              title="Chưa có đánh giá phù hợp"
              description={page > 1 ? "Bạn có thể quay lại trang đầu để tiếp tục xem."
                : "Thử bộ lọc khác hoặc ghé trang một quán để chia sẻ trải nghiệm của bạn."}
            >
              {(page > 1 || filter !== "latest") && (
                <button className="button secondary" onClick={() => setParams({})}>Xem đánh giá mới nhất</button>
              )}
            </EmptyState>
          )}
          <Pagination page={page} totalPages={reviews.data?.totalPages ?? 0} onChange={choosePage} />
        </section>
        <aside className="participation-aside" aria-labelledby="community-guidelines-title">
          <Icon name="message" size={26} />
          <h2 id="community-guidelines-title">Khi viết đánh giá</h2>
          <ul>
            <li>Kể về món bạn đã gọi, giá và trải nghiệm của bạn.</li>
            <li>Góp ý cụ thể, lịch sự với quán và những người cùng chia sẻ.</li>
            <li>Dùng ảnh bạn tự chụp và tránh để lộ thông tin riêng tư.</li>
          </ul>
          <Link to="/lien-he" className="text-button">Góp ý thông tin quán <Icon name="arrow" size={16} /></Link>
        </aside>
      </div>
    </div>
  );
}