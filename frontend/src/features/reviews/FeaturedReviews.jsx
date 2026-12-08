import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { placesApi } from "../places/placesApi";
import { useResource } from "../../shared/hooks/useResource";
import { dateLabel } from "../../shared/format";
import { Icon } from "../../shared/ui/Icon";
import { Modal } from "../../shared/ui/Modal";
import { Photo } from "../../shared/ui/Photo";
import { ReviewInteractions } from "./ReviewInteractions";
import { FeaturedReviewBook } from "./FeaturedReviewBook";
import "./FeaturedReviews.css";

const bookFoldDurationMs = 1120;

const bookCoverLabel = (
  <>
    <img className="featured-book-cover-art" src="/images/participation/so-tay-chibi-tach-nen.png"
      alt="" width="1208" height="1302" />
    <span className="sr-only">Mở sổ tay</span>
  </>
);

function reviewPreview(content) {
  const text = content.trim().replace(/\s+/g, " ");
  if (text.length <= 80) return text;
  const excerpt = text.slice(0, 80);
  const boundary = excerpt.lastIndexOf(" ");
  return `${excerpt.slice(0, boundary > 40 ? boundary : 80).replace(/[.,;:!?…]+$/, "")}...`;
}

function FeaturedReviewMeta({ review }) {
  const name = review.author.displayName;
  return (
    <div className="featured-review-meta">
      <span className="avatar-initial" aria-hidden="true">{name[0]}</span>
      <div>
        <h3>{name}</h3>
        {review.isSample ? <span className="status-badge">Đánh giá mẫu</span>
          : <time dateTime={review.createdAt}>{dateLabel(review.createdAt)}</time>}
      </div>
      <span className="featured-review-rating"><Icon name="star" size={15} />{review.rating}/5</span>
    </div>
  );
}

function FeaturedReviewPreview({ review, onOpen }) {
  return (
    <article className="featured-review-card">
      <FeaturedReviewMeta review={review} />
      <blockquote><button type="button" className="featured-review-open"
        aria-label={`Đọc đầy đủ đánh giá của ${review.author.displayName} tại ${review.placeName}`}
        onClick={() => onOpen(review)}>{reviewPreview(review.content)}</button></blockquote>
      <div className="featured-review-footer">
        <button type="button" className="text-button featured-review-read-more" onClick={() => onOpen(review)}
          aria-label={`Đọc tiếp đánh giá tại ${review.placeName}`}>Đọc tiếp <Icon name="arrow" size={14} /></button>
      </div>
      {!review.isSample && <ReviewInteractions reviewId={review.id} authorId={review.author.id} />}
    </article>
  );
}

function FeaturedBookContent({ onOpenReview, closeButton, bookOpen, opening }) {
  const { data: places, loading, error, retry } = useResource(placesApi.allPlaces);
  if (!loading && !error && places?.length) {
    return <FeaturedReviewBook places={places} coverLabel={bookCoverLabel} closeButton={closeButton}
      bookOpen={bookOpen} opening={opening} renderReview={(review) => (
      <FeaturedReviewPreview key={review.id} review={review} onOpen={onOpenReview} />
    )} />;
  }
  return (
    <>
      <div className="featured-review-state" role="status">
        <p>{loading ? "Đang mở sổ tay món ngon…"
          : error ? "Chưa tải được danh sách quán trong sổ tay." : "Chưa có quán trong sổ tay."}</p>
        {error && <button type="button" className="text-button" onClick={retry}>Thử lại</button>}
      </div>
      <div className="featured-book-close-row">{closeButton}</div>
    </>
  );
}

export function FeaturedReviews() {
  const [bookState, setBookState] = useState("unopened");
  const [opening, setOpening] = useState(false);
  const bookOpen = bookState === "open";
  const bookVisible = bookOpen || bookState === "closing";
  const openButton = useRef(null);
  const bookPanel = useRef(null);
  const [selected, setSelected] = useState(null);
  const [imageIndex, setImageIndex] = useState(0);
  const openReview = (review) => {
    setImageIndex(0);
    setSelected(review);
  };
  const images = selected?.images ?? [];
  const selectedImage = images?.[imageIndex];
  useEffect(() => {
    if (bookState === "open") bookPanel.current?.focus({ preventScroll: true });
    if (bookState === "closed") openButton.current?.focus();
    if (bookState === "closing") {
      const timer = window.setTimeout(() => setBookState("closed"), bookFoldDurationMs);
      return () => window.clearTimeout(timer);
    }
  }, [bookState]);
  function closeBook() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setBookState("closed");
      return;
    }
    const book = bookPanel.current?.querySelector(".featured-book-body");
    book?.scrollIntoView({ block: book.offsetHeight > window.innerHeight ? "start" : "center", behavior: "instant" });
    setBookState("closing");
  }
  const closeButton = (
    <button type="button" className="button secondary featured-book-close" onClick={closeBook}>
      <Icon name="close" size={15} /> Đóng sổ tay
    </button>
  );

  return (
    <section className="featured-reviews" aria-labelledby="featured-reviews-title">
      <div className="container">
        <div className="featured-reviews-heading">
          <div>
            <h2 id="featured-reviews-title">Sổ tay món ngon quanh Làng</h2>
            <p>Lật từng trang hoặc chọn quán để xem ảnh, thực đơn và đánh giá nổi bật.</p>
          </div>
          <Link className="button secondary" to="/cong-dong">Ghé cộng đồng <Icon name="arrow" size={17} /></Link>
        </div>
        {!bookVisible && (
          <button ref={openButton} type="button" className="featured-book-toggle featured-book-front"
            aria-expanded={false} aria-controls="featured-book-content" onClick={() => {
              setOpening(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
              setBookState("open");
            }}>
            {bookCoverLabel}
          </button>
        )}
        <div ref={bookPanel} id="featured-book-content" className="featured-book-content" tabIndex={-1}
          data-book-state={bookState} style={{ "--book-fold-duration": `${bookFoldDurationMs}ms` }}
          onAnimationEnd={(event) => {
            if (event.animationName === "featured-book-unfold") setOpening(false);
          }}
          hidden={!bookVisible} inert={!bookOpen}>
          {bookState !== "unopened" && (
            <FeaturedBookContent onOpenReview={openReview} closeButton={closeButton} bookOpen={bookOpen} opening={opening} />
          )}
        </div>
      </div>
      {selected && (
        <Modal title={`Trải nghiệm tại ${selected.placeName}`} onClose={() => setSelected(null)}>
          <FeaturedReviewMeta review={selected} />
          <p className="featured-review-full-content">{selected.content}</p>
          {!selected.isSample && <ReviewInteractions reviewId={selected.id} authorId={selected.author.id} showReplies />}
          {selectedImage && (
            <div className="featured-review-gallery">
              <Photo key={selectedImage.id} src={selectedImage.imageUrl}
                alt={selectedImage.altText || `Ảnh trải nghiệm tại ${selected.placeName}, ảnh ${imageIndex + 1}`} />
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
            <Link className="button primary" to={`/quan/${selected.placeSlug}`}
              onClick={() => setSelected(null)}>Xem quán và đánh giá <Icon name="arrow" size={16} /></Link>
          </div>
        </Modal>
      )}
    </section>
  );
}
