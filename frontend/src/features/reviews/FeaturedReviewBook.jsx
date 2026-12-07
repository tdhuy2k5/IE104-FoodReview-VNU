import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { placesApi } from "../places/placesApi";
import { publicPlaceSource } from "../places/placeSources";
import { priceRange } from "../../shared/format";
import { useResource } from "../../shared/hooks/useResource";
import { Icon } from "../../shared/ui/Icon";
import { Modal } from "../../shared/ui/Modal";
import { Photo } from "../../shared/ui/Photo";
import { Select } from "../../shared/ui/Select";
import { reactionChanged } from "./ReviewInteractions";
import { reviewsApi } from "./reviewsApi";

function BookMenu({ detail, expanded, onToggle }) {
  if (detail.loading) return <p className="muted" role="status">Đang tải thực đơn…</p>;
  if (detail.error) {
    return <button type="button" className="text-button" onClick={detail.retry}>Thử tải lại thực đơn</button>;
  }

  const items = detail.data?.menuItems ?? [];
  if (!items.length) return <p className="muted">Quán chưa có thực đơn.</p>;

  const visible = expanded ? items : items.slice(0, 5);
  const groups = [
    { label: "Món chính", items: visible.filter((item) => !item.isAddOn) },
    { label: "Món thêm", items: visible.filter((item) => item.isAddOn) },
  ];
  return (
    <>
      {items.length > 5 && (
        <button type="button" className="text-button featured-book-menu-toggle"
          aria-expanded={expanded} onClick={onToggle}>
          {expanded ? "Thu gọn thực đơn" : `Xem đủ ${items.length} món`} <Icon name="chevron" size={15} />
        </button>
      )}
      <div className="featured-book-scroll" role="region" aria-label="Danh sách món" tabIndex={0}>
        {groups.filter((group) => group.items.length).map((group) => (
          <div key={group.label} className="featured-book-menu-group">
            <h4>{group.label}</h4>
            <ul>
              {group.items.map((item) => (
                <li key={item.id}>
                  <span>{item.name}</span>
                  <strong>{item.price > 0 ? priceRange(item.price, item.priceMax ?? item.price) : "Chưa có giá"}</strong>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {items.some((item) => publicPlaceSource(item.priceSourceUrl)) && (
          <p className="featured-book-price-note">Nguồn giá từng món có ở trang chi tiết.</p>
        )}
      </div>
    </>
  );
}

const pageTurnMs = 960;
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function BookSpreadPages({ place, renderReview, onOpenPhoto, direction, incoming = false, menuExpanded = false, onToggleMenu }) {
  const { id, slug } = place;
  const detail = useResource(
    useCallback((signal) => placesApi.place(slug, signal), [slug]),
    true,
  );
  const { data: review, loading: reviewLoading, error: reviewError, retry: retryReview } = useResource(
    useCallback((signal) => reviewsApi.featuredForPlace(id, signal), [id]),
    true,
  );
  useEffect(() => {
    window.addEventListener(reactionChanged, retryReview);
    return () => window.removeEventListener(reactionChanged, retryReview);
  }, [retryReview]);
  const cover = place.coverImageUrl;
  const photoSource = publicPlaceSource(detail.data?.photoSourceUrl);
  const face = incoming ? "back" : "front";
  const frontSide = direction === "next" ? "right" : "left";
  const backSide = direction === "next" ? "left" : "right";
  const movingSide = direction && (incoming ? backSide : frontSide);

  return (
    <div className="featured-book-pages" data-book-layer={incoming ? "incoming" : "current"} inert={Boolean(direction)}>
      <div className="featured-book-side" data-side="left" data-leaf-face={movingSide === "left" ? face : undefined}>
        <div className="featured-book-page featured-book-profile">
          <div>
            <Photo src={cover} alt={place.name} className="featured-book-photo" />
            {cover && (
              <button type="button" className="text-button featured-book-photo-link"
                onClick={() => onOpenPhoto({ cover, name: place.name, source: photoSource })}>
                Xem ảnh lớn <Icon name="arrow" size={15} />
              </button>
            )}
            {!cover && photoSource && (
              <a href={photoSource} className="text-button featured-book-photo-link"
                target="_blank" rel="noopener noreferrer">Xem ảnh tại nguồn <Icon name="arrow" size={15} /></a>
            )}
          </div>
          <div>
            <p className="featured-book-category">{place.categoryName}</p>
            <h3>{place.name}</h3>
            {(place.address || place.areaName) && (
              <p className="featured-book-area"><Icon name="pin" size={16} /> {place.address || place.areaName}</p>
            )}
            {place.isDemo && <span className="status-badge">Quán mẫu</span>}
            <Link className="text-button featured-review-place" to={`/quan/${encodeURIComponent(slug)}`}>
              Xem chi tiết quán <Icon name="arrow" size={16} />
            </Link>
          </div>
        </div>
      </div>
      <div className="featured-book-side" data-side="right" data-leaf-face={movingSide === "right" ? face : undefined}>
        <div className="featured-book-right-page">
          <div className="featured-book-page featured-book-menu">
            <h3><Icon name="fork" size={21} /> Thực đơn</h3>
            <BookMenu detail={detail} expanded={menuExpanded} onToggle={onToggleMenu} />
          </div>
          <div className="featured-book-review">
            <h3><Icon name="star" size={19} /> Đánh giá nổi bật</h3>
            <div className="featured-book-scroll" role="region" aria-label="Nội dung đánh giá nổi bật" tabIndex={0}>
              {review ? renderReview(review)
                : reviewLoading ? <p className="muted" role="status">Đang tải đánh giá…</p>
                : reviewError ? <button type="button" className="text-button" onClick={retryReview}>Thử tải lại đánh giá</button>
                : <p className="muted">Quán chưa có đánh giá nổi bật.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FeaturedReviewBook({ places, renderReview, coverLabel, closeButton, bookOpen, opening }) {
  const [page, setPage] = useState(0);
  const [turn, setTurn] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [menuExpanded, setMenuExpanded] = useState(false);
  const bookBody = useRef(null);
  const index = Math.min(page, places.length - 1);
  const place = places[index];
  const activeTurn = bookOpen ? turn : null;

  const finishTurn = useCallback(() => {
    if (!activeTurn) return;
    setPage(activeTurn.index);
    setTurn(null);
  }, [activeTurn]);

  useEffect(() => {
    if (!bookOpen) setTurn(null);
    if (!bookOpen) setMenuExpanded(false);
  }, [bookOpen]);

  useEffect(() => {
    if (!activeTurn) return;
    const motion = window.matchMedia(reducedMotionQuery);
    // Finish even if reduced motion or a viewport change cancels the CSS animation.
    const timer = window.setTimeout(finishTurn, pageTurnMs + 80);
    const onMotionChange = (event) => { if (event.matches) finishTurn(); };
    motion.addEventListener("change", onMotionChange);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener("change", onMotionChange);
    };
  }, [activeTurn, finishTurn]);

  function goToPage(next, animate = true) {
    if (activeTurn || next === index || next < 0 || next >= places.length) return;
    if (menuExpanded) {
      const body = bookBody.current;
      if (body.getBoundingClientRect().top < 0) body.scrollIntoView({ block: "start", behavior: "instant" });
      setMenuExpanded(false);
    }
    if (!animate || window.matchMedia(reducedMotionQuery).matches) {
      setPage(next);
      return;
    }
    setTurn({
      index: next,
      direction: next < index ? "previous" : "next",
    });
  }

  function handleSpreadClick(event) {
    const spread = event.currentTarget;
    const target = event.target;
    if (activeTurn || event.defaultPrevented || !spread.contains(target) ||
        target.closest("a, button, input, select, textarea, label, dialog, [role='button'], [contenteditable]")) return;

    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && spread.contains(selection.anchorNode)) return;

    const profile = spread.querySelector('[data-side="left"]');
    const rightPage = spread.querySelector('[data-side="right"]');
    const left = profile.getBoundingClientRect();
    const right = rightPage.getBoundingClientRect();
    const stacked = rightPage.offsetTop > profile.offsetTop;
    const previous = stacked
      ? event.clientY < (left.bottom + right.top) / 2
      : event.clientX < (left.right + right.left) / 2;
    goToPage(index + (previous ? -1 : 1));
  }

  return (
    <div className="featured-book">
      <div className="featured-book-index">
        <span><Icon name="pin" size={16} /> Mục lục · {places.length} quán</span>
        <div className="featured-book-index-controls">
          <button type="button" className="icon-button featured-book-index-arrow" aria-label="Lùi một trang"
            aria-disabled={Boolean(activeTurn) || index === 0} onClick={() => goToPage(index - 1)}><Icon name="arrowLeft" size={18} /></button>
          <Select label="Chọn quán trong sổ tay" value={String(index)} onChange={(value) => goToPage(Number(value), false)}>
            {places.map((entry, pageIndex) => (
              <option key={entry.id} value={pageIndex}>{`${pageIndex + 1}. ${entry.name}`}</option>
            ))}
          </Select>
          <button type="button" className="icon-button featured-book-index-arrow" aria-label="Tiến một trang"
            aria-disabled={Boolean(activeTurn) || index === places.length - 1} onClick={() => goToPage(index + 1)}><Icon name="arrow" size={18} /></button>
        </div>
      </div>
      <div ref={bookBody} className="featured-book-body">
        <div className="featured-book-rotation" aria-hidden="true">
          <div className="featured-book-volume">
            <div className="featured-book-front featured-book-volume-front">{coverLabel}</div>
            <div className="featured-book-paper-edge" />
          </div>
        </div>
        <div className="featured-book-cover" data-menu-expanded={menuExpanded || undefined}>
          <div className="featured-book-spread" onClick={handleSpreadClick}
            data-turning={activeTurn?.direction} data-opening={opening || undefined}
            style={{ "--page-turn-duration": `${pageTurnMs}ms` }}
            onAnimationEnd={(event) => {
              if (["featured-book-leaf-front", "featured-book-mobile-out"].includes(event.animationName)) finishTurn();
            }}
            data-previous={index > 0} data-next={index < places.length - 1}>
            <BookSpreadPages key={place.id} place={place} renderReview={renderReview}
              onOpenPhoto={setPhoto} direction={activeTurn?.direction} menuExpanded={menuExpanded}
              onToggleMenu={() => setMenuExpanded((expanded) => !expanded)} />
            {activeTurn && (
              <BookSpreadPages key={places[activeTurn.index].id} place={places[activeTurn.index]} renderReview={renderReview}
                onOpenPhoto={setPhoto} direction={activeTurn.direction} incoming />
            )}
          </div>
        </div>
      </div>
      <nav className="featured-book-nav" aria-label="Lật trang sổ tay"
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          goToPage(index + (event.key === "ArrowLeft" ? -1 : 1));
        }}>
        <button type="button" className="button secondary" aria-disabled={Boolean(activeTurn) || index === 0}
          onClick={() => goToPage(index - 1)}>
          <Icon name="arrowLeft" size={17} /> Trang trước
        </button>
        {closeButton}
        <button type="button" className="button secondary" aria-disabled={Boolean(activeTurn) || index === places.length - 1}
          onClick={() => goToPage(index + 1)}>
          Trang sau <Icon name="arrow" size={17} />
        </button>
        <span role="status">Trang {index + 1} / {places.length}<span className="sr-only"> · {place.name}</span></span>
      </nav>
      {photo && (
        <Modal title={`Ảnh của ${photo.name}`} onClose={() => setPhoto(null)}>
          <div className="featured-review-gallery"><Photo src={photo.cover} alt={photo.name} /></div>
          {photo.source && <a className="text-button featured-book-photo-link" href={photo.source}
            target="_blank" rel="noopener noreferrer">Nguồn ảnh <Icon name="arrow" size={15} /></a>}
        </Modal>
      )}
    </div>
  );
}
