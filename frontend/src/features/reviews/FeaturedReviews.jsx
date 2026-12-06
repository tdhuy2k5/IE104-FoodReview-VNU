import { useState } from "react";
import { Link } from "react-router-dom";
import { placesApi } from "../places/placesApi";
import { reviewsApi } from "./reviewsApi";
import { useResource } from "../../shared/hooks/useResource";
import { dateLabel } from "../../shared/format";
import { Icon } from "../../shared/ui/Icon";
import { Modal } from "../../shared/ui/Modal";
import { Photo } from "../../shared/ui/Photo";
import { ReviewInteractions } from "./ReviewInteractions";
import "./FeaturedReviews.css";

function compareCommunityReviews(a, b) {
  return b.rating - a.rating || Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

export async function loadFeaturedReviews(signal, limit = 3) {
  const poolSize = Math.max(12, limit * 3);
  const list = await placesApi.places({ SortBy: "rating", PageIndex: 1, PageSize: poolSize }, signal);
  const places = list.items.filter((place) => place.status === 1 && !place.isDemo);
  const candidateCount = Math.max(6, limit * 2);
  const communityCandidates = places.filter((place) => place.reviewCount > 0).slice(0, candidateCount);
  const communityResults = await Promise.allSettled(
    communityCandidates.map(async (place) => {
      const page = await reviewsApi.reviews(place.id, 1, signal);
      const review = page.items
        .filter((item) => item.placeId === place.id && item.status === 1 && item.rating >= 4 && item.content.trim())
        .sort(compareCommunityReviews)[0];
      return review ? { review, place } : null;
    }),
  );
  const items = communityResults
    .flatMap((result) =>
      result.status === "fulfilled" && result.value ? [result.value] : [],
    )
    .sort((a, b) => compareCommunityReviews(a.review, b.review))
    .slice(0, limit);
  return {
    items,
    failed: communityResults.some((result) => result.status === "rejected"),
  };
}

function reviewPreview(content) {
  const text = content.trim().replace(/\s+/g, " ");
  if (text.length <= 80) return text;
  const excerpt = text.slice(0, 80);
  const boundary = excerpt.lastIndexOf(" ");
  return `${excerpt.slice(0, boundary > 40 ? boundary : 80).replace(/[.,;:!?…]+$/, "")}...`;
}

function FeaturedReviewMeta({ entry }) {
  const name = entry.review.author.displayName;
  return (
    <div className="featured-review-meta">
      <span className="avatar-initial" aria-hidden="true">{name[0]}</span>
      <div>
        <h3>{name}</h3>
        <time dateTime={entry.review.createdAt}>{dateLabel(entry.review.createdAt)}</time>
      </div>
      <span className="featured-review-rating"><Icon name="star" size={15} />{entry.review.rating}/5</span>
    </div>
  );
}

export function FeaturedReviews() {
  const [selected, setSelected] = useState(null);
  const [imageIndex, setImageIndex] = useState(0);
  const openReview = (entry) => {
    setImageIndex(0);
    setSelected(entry);
  };
  const resource = useResource(loadFeaturedReviews);
  const images = selected?.source === "community" ? selected.review.images : [];
  const selectedImage = images?.[imageIndex];

  return (
    <section className="featured-reviews" aria-labelledby="featured-reviews-title">
      <div className="container">
        <div className="featured-reviews-heading">
          <div>
            <span className="eyebrow">Ngon hơn khi cùng chia sẻ</span>
            <h2 id="featured-reviews-title">Đánh giá nổi bật</h2>
            <p>Một chút trải nghiệm, thêm một quán ngon.</p>
          </div>
          <Link className="button secondary" to="/cong-dong">Ghé cộng đồng <Icon name="arrow" size={17} /></Link>
        </div>
        {resource.loading ? (
          <div className="featured-review-grid" role="status" aria-label="Đang tải đánh giá nổi bật">
            {[0, 1, 2].map(index => <div key={index} className="featured-review-skeleton" aria-hidden="true"><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line short" /></div>)}
          </div>
        ) : resource.error ? (
          <div className="featured-review-state" role="status"><p>Chưa tải được đánh giá nổi bật.</p><button className="text-button" aria-label="Tải lại đánh giá nổi bật" onClick={resource.retry}>Thử lại</button></div>
        ) : (
          <>
            {resource.data?.items.length ? (
              <div className="featured-review-grid">
                {resource.data.items.map((entry) => {
                  const { place, review } = entry;
                  const name = review.author.displayName;
                  return (
                    <article className="featured-review-card" key={review.id}>
                      <FeaturedReviewMeta entry={entry} />
                      <blockquote><button type="button" className="featured-review-open"
                        aria-label={`Đọc đầy đủ đánh giá của ${name} tại ${place.name}`}
                        onClick={() => openReview(entry)}>{reviewPreview(review.content)}</button></blockquote>
                      <div className="featured-review-footer">
                        <Link className="featured-review-place" to={`/quan/${place.slug}`}>{place.name}</Link>
                        <button type="button" className="text-button featured-review-read-more" onClick={() => openReview(entry)}
                          aria-label={`Đọc tiếp đánh giá tại ${place.name}`}>Đọc tiếp <Icon name="arrow" size={14} /></button>
                      </div>
                      <ReviewInteractions reviewId={review.id} authorId={review.author.id} />
                    </article>
                  );
                })}
              </div>
            ) : !resource.data?.failed && (
              <div className="featured-review-state"><p>Chưa có đánh giá nổi bật. Ghé một quán và chia sẻ trải nghiệm của bạn nhé.</p><Link className="text-button" to="/dia-diem">Khám phá quán ngon <Icon name="arrow" size={15} /></Link></div>
            )}
            {resource.data?.failed && <div className="featured-review-state" role="status"><p>Một số đánh giá chưa tải được.</p><button className="text-button" aria-label="Tải lại đánh giá nổi bật" onClick={resource.retry}>Thử lại</button></div>}
          </>
        )}
      </div>
      {selected && (
        <Modal title={`Trải nghiệm tại ${selected.place.name}`} onClose={() => setSelected(null)}>
          <FeaturedReviewMeta entry={selected} />
          <p className="featured-review-full-content">{selected.review.content}</p>
          <ReviewInteractions reviewId={selected.review.id} authorId={selected.review.author.id} showReplies />
          {selectedImage && (
            <div className="featured-review-gallery">
              <Photo key={selectedImage.id} src={selectedImage.imageUrl}
                alt={selectedImage.altText || `Ảnh trải nghiệm tại ${selected.place.name}, ảnh ${imageIndex + 1}`} />
              {images.length > 1 && (
                <div className="featured-review-gallery-controls">
                  <button type="button" className="icon-button" aria-label="Ảnh trước"
                    onClick={() => setImageIndex((imageIndex - 1 + images.length) % images.length)}>‹</button>
                  <span role="status" aria-live="polite">{imageIndex + 1} / {images.length}</span>
                  <button type="button" className="icon-button" aria-label="Ảnh tiếp theo"
                    onClick={() => setImageIndex((imageIndex + 1) % images.length)}>›</button>
                </div>
              )}
            </div>
          )}
          <div className="form-actions">
            <button type="button" className="button secondary" onClick={() => setSelected(null)}>Đóng</button>
            <Link className="button primary" to={`/quan/${selected.place.slug}`}
              onClick={() => setSelected(null)}>Xem quán và đánh giá <Icon name="arrow" size={16} /></Link>
          </div>
        </Modal>
      )}
    </section>
  );
}
