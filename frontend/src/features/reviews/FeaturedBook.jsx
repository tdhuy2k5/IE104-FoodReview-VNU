import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Photo } from "../../shared/ui/Photo";
import { priceRange, dateLabel } from "../../shared/format";

const pad = (n) => String(n).padStart(2, "0");
const authorOf = (review) =>
  review.author?.displayName || review.name || "Ẩn danh";

function detailRows(place) {
  return [
    {
      label: "Khoảng giá",
      value:
        place.priceMax === 0
          ? "Chưa có giá"
          : priceRange(place.priceMin, place.priceMax),
    },
    { label: "Giờ mở", value: place.openingHours || "Đang cập nhật" },
    {
      label: "Đánh giá",
      value: `★ ${Number(place.averageRating || 0).toFixed(1)} · ${
        place.reviewCount || 0
      } lượt`,
    },
  ];
}

function BookHead() {
  return (
    <div className="hp-section-head">
      <div>
        <span className="hp-eyebrow">Ngon hơn khi cùng chia sẻ</span>
        <h2 className="hp-section-title">Đánh giá nổi bật.</h2>
      </div>
      <Link className="hp-link hp-section-link" to="/cong-dong">
        Ghé cộng đồng →
      </Link>
    </div>
  );
}

/** Left page of a spread — the place. */
function LeftPage({ entry, page }) {
  const { place } = entry;
  return (
    <article className="hp-book-page hp-book-page--left">
      <div className="hp-book-pcontent">
        <span className="hp-book-kicker">Nổi bật</span>
        <div className="hp-book-photo">
          <Photo src={place.coverImageUrl} alt={place.name} />
        </div>
        <h3 className="hp-book-name">{place.name}</h3>
        <p className="hp-book-meta">
          {place.categoryName} · {place.areaName}
        </p>
        <p className="hp-book-addr">
          {place.address || place.areaName || "Đang cập nhật"}
        </p>
      </div>
      <span className="hp-book-pagenum hp-book-pagenum--l" aria-hidden="true">
        {pad(page)}
      </span>
    </article>
  );
}

/** Right page of a spread — the review. */
function RightPage({ entry, page }) {
  const { place, review } = entry;
  return (
    <article className="hp-book-page hp-book-page--right">
      <div className="hp-book-pcontent">
        <blockquote className="hp-book-quote">“{review.content}”</blockquote>
        <p className="hp-book-author">
          — {authorOf(review)}
          {review.createdAt ? `, ${dateLabel(review.createdAt)}` : ""}
        </p>
        <dl className="hp-book-details">
          {detailRows(place).map((row) => (
            <div className="hp-book-row" key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
        <Link
          className="hp-book-cta"
          to={`/quan/${encodeURIComponent(place.slug)}`}
        >
          Xem quán →
        </Link>
      </div>
      <span className="hp-book-pagenum hp-book-pagenum--r" aria-hidden="true">
        {pad(page)}
      </span>
    </article>
  );
}

export function FeaturedBook({ entries = [], loading = false }) {
  const [index, setIndex] = useState(0);
  const [flipState, setFlipState] = useState(null);
  const list = entries.slice(0, 9);
  const count = list.length;

  // Tự động lật trang mỗi 5 giây. Bộ đếm được đặt lại sau mỗi lần lật
  // (kể cả khi người dùng tự bấm) nhờ phụ thuộc vào `index`.
  useEffect(() => {
    if (count < 2) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setFlipState((value) =>
        value === null ? { target: (index + 1) % count, dir: 1 } : value,
      );
    }, 5000);
    return () => window.clearInterval(timer);
  }, [index, count]);

  if (loading && !list.length) {
    return (
      <section className="hp-book-section" aria-label="Đánh giá nổi bật">
        <div className="hp-wrap">
          <BookHead />
          <div className="hp-book">
            <div className="hp-book-loading" role="status">
              Đang tải đánh giá nổi bật…
            </div>
          </div>
        </div>
      </section>
    );
  }
  if (!list.length) return null;

  const flipping = flipState !== null;
  const backward = flipState?.dir === -1;
  const targetIndex = flipState?.target ?? index;
  const current = list[index];
  const target = list[targetIndex];
  const leftPage = index * 2 + 1;
  const targetLeftPage = targetIndex * 2 + 1;
  const targetRightPage = targetIndex * 2 + 2;

  const flip = (step) => {
    if (flipping || count < 2) return;
    setFlipState({
      target: (index + step + count) % count,
      dir: step < 0 ? -1 : 1,
    });
  };
  const finishFlip = () => {
    if (flipState) setIndex(flipState.target);
    setFlipState(null);
  };
  const jump = (value) => {
    if (!flipping) setIndex(value);
  };

  const baseLeft = backward ? target : current;
  const baseRight = backward ? current : target;
  const baseLeftPage = backward ? targetLeftPage : leftPage;
  const baseRightPage = backward ? leftPage + 1 : targetRightPage;

  const leafFront = backward ? (
    <LeftPage entry={current} page={leftPage} />
  ) : (
    <RightPage entry={current} page={leftPage + 1} />
  );
  const leafBack = backward ? (
    <RightPage entry={target} page={targetRightPage} />
  ) : (
    <LeftPage entry={target} page={targetLeftPage} />
  );

  return (
    <section className="hp-book-section" aria-label="Đánh giá nổi bật">
      <div className="hp-wrap">
        <BookHead />
        <div className="hp-book">
          <div className="hp-book-stage">
            <div className="hp-book-spread">
              <button
                type="button"
                className="hp-book-flip hp-book-flip--left"
                onClick={() => flip(-1)}
                disabled={flipping || count < 2}
                aria-label="Lật trang trước"
              />
              <LeftPage entry={baseLeft} page={baseLeftPage} />
              <RightPage entry={baseRight} page={baseRightPage} />
              <button
                type="button"
                className="hp-book-flip hp-book-flip--right"
                onClick={() => flip(1)}
                disabled={flipping || count < 2}
                aria-label="Lật trang sau"
              />
            </div>
            <span className="hp-book-spine" aria-hidden="true" />
            {flipping && (
              <div
                className={`hp-book-leaf${
                  backward ? " hp-book-leaf--prev" : ""
                }`}
                onAnimationEnd={finishFlip}
                aria-hidden="true"
              >
                <div className="hp-book-leaf-face hp-book-leaf-face--front">
                  {leafFront}
                </div>
                <div className="hp-book-leaf-face hp-book-leaf-face--back">
                  {leafBack}
                </div>
              </div>
            )}
          </div>
          <div className="hp-book-foot">
            <div className="hp-book-bars">
              {list.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  className={i === index ? "on" : ""}
                  disabled={flipping}
                  onClick={() => jump(i)}
                  aria-label={`Mở trang ${i * 2 + 1}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
