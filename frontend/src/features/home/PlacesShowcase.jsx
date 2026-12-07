import { Link } from "react-router-dom";
import { Icon } from "../../shared/ui/Icon";
import { Photo } from "../../shared/ui/Photo";
import { priceRange } from "../../shared/format";
import { SaveButton } from "../places/RestaurantCard";

function ShowcaseCard({ place }) {
  const url = `/quan/${encodeURIComponent(place.slug)}`;
  const count = place.reviewCount ?? 0;
  return (
    <article className="hp-place">
      <Link className="hp-place-photo" to={url} tabIndex={-1} aria-hidden="true">
        <Photo src={place.coverImageUrl} alt={place.name} />
      </Link>
      <h3>
        <Link to={url}>{place.name}</Link>
      </h3>
      <p className="hp-place-cat">
        {place.categoryName} · {place.areaName}
      </p>
      <p className="hp-place-price">
        {place.priceMax === 0
          ? "Chưa có giá"
          : priceRange(place.priceMin, place.priceMax)}
      </p>
      <div className="hp-place-foot">
        <span className="hp-place-rating">
          {count > 0 ? (
            <>
              <Icon name="star" size={14} />
              {place.averageRating.toFixed(1)} · {count} đánh giá
            </>
          ) : (
            "Chưa có đánh giá"
          )}
        </span>
        <SaveButton place={place} text="Lưu" />
      </div>
    </article>
  );
}

export function PlacesShowcase({ places, total }) {
  if (!places.length) return null;
  return (
    <section className="hp-section" aria-label="Địa điểm quanh Làng">
      <div className="hp-wrap">
        <div className="hp-section-head">
          <div>
            <span className="hp-eyebrow">Địa điểm quanh làng</span>
            <h2 className="hp-section-title">Sáu quán, sáu lý do ghé.</h2>
          </div>
          <Link className="hp-link hp-section-link" to="/dia-diem">
            Xem tất cả {total} quán →
          </Link>
        </div>
        <div className="hp-rule" />
        <div className="hp-place-grid">
          {places.slice(0, 6).map((place) => (
            <ShowcaseCard key={place.id} place={place} />
          ))}
        </div>
      </div>
    </section>
  );
}
