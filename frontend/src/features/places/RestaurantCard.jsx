import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../account/AuthContext";
import { useFavorites } from "../account/FavoritesContext";
import { Icon } from "../../shared/ui/Icon";
import { Photo } from "../../shared/ui/Photo";
import { priceRange } from "../../shared/format";
import { useTilt } from "../../shared/hooks/useTilt";
export function SaveButton({
  place,
  label = false,
}) {
  const { user } = useAuth(),
    favorite = useFavorites(),
    location = useLocation();
  const saved = favorite.places.some((p) => p.id === place.id),
    pending = favorite.pending.has(place.id);
  if (!user)
    return (
      <Link
        className={`save-button ${label ? "with-label" : ""}`}
        aria-label={`Đăng nhập để lưu ${place.name}`}
        to={`/dang-nhap?next=${encodeURIComponent(location.pathname + location.search)}`}
      >
        <Icon name="bookmark" size={18} />
        {label && "Lưu quán"}
      </Link>
    );
  return (
    <button
      type="button"
      className={`save-button ${saved ? "is-saved" : ""} ${label ? "with-label" : ""}`}
      disabled={pending || favorite.loading || !!favorite.error}
      aria-pressed={saved}
      aria-label={`${saved ? "Bỏ lưu" : "Lưu"} ${place.name}`}
      title={
        favorite.error
          ? "Chưa tải được danh sách đã lưu. Hãy thử lại ở tài khoản."
          : undefined
      }
      onClick={() => void favorite.toggle(place)}
    >
      <Icon name="bookmark" size={18} />
      {label && (pending ? "Đang lưu…" : saved ? "Đã lưu quán" : "Lưu quán")}
    </button>
  );
}
export function RestaurantCard({
  place,
  priority = false,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const tilt = useTilt(2);
  const url = `/quan/${encodeURIComponent(place.slug)}`;
  const state = { from: location.pathname + location.search };
  const reviewCount = place.reviewCount ?? 0;

  function openDetails(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;
    if (event.target.closest("a, button") || window.getSelection()?.toString()) return;
    navigate(url, { state });
  }

  return (
    <article
      className="restaurant-card"
      onClick={openDetails}
      {...tilt}
    >
      <Link
        className="card-image-link"
        to={url}
        state={state}
        tabIndex={-1}
        aria-hidden="true"
      >
        <Photo src={place.coverImageUrl} alt={place.name} priority={priority} />
          <span className="category-badge">{place.isDemo ? "Quán mẫu" : place.categoryName}</span>
      </Link>
      <div className="card-body">
        <div className="card-rating">
          {reviewCount > 0 && (
            <>
              <Icon name="star" size={15} />
              <strong aria-label={`${place.averageRating.toFixed(1)} sao`}>
                {place.averageRating.toFixed(1)}
              </strong>
            </>
          )}
          <span>
            {reviewCount > 0 ? `${reviewCount} đánh giá${place.isDemo ? " mẫu" : ""}` : "Chưa có đánh giá"}
          </span>
        </div>
        <h3>
          <Link to={url} state={state}>
            {place.name}
          </Link>
        </h3>
        <p className="card-area">
          <Icon name="pin" size={15} />
          {place.areaName}
        </p>
        <div className="card-bottom">
          <span className="card-price">
            {place.priceMax > 0 ? priceRange(place.priceMin, place.priceMax) : "Chưa có giá"}
            <small>{place.isDemo ? "Giá minh họa" : "Giá tham khảo"}</small>
          </span>
          <SaveButton place={place} />
        </div>
      </div>
    </article>
  );
}
