import { useCallback, useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { placesApi } from "../features/places/placesApi";
import { reviewsApi } from "../features/reviews/reviewsApi";
import { useResource } from "../shared/hooks/useResource";
import { positiveInt } from "../features/places/usePlaceFilters";
import { useTilt } from "../shared/hooks/useTilt";
import { useAuth } from "../features/account/AuthContext";
import { Icon } from "../shared/ui/Icon";
import { Photo } from "../shared/ui/Photo";
import {
  EmptyState,
  ErrorState,
  LoadingCards,
} from "../shared/ui/States";
import { Pagination } from "../shared/ui/Pagination";
import { SaveButton } from "../features/places/RestaurantCard";
import { ReviewForm } from "../features/reviews/ReviewForm";
import { ReviewCard } from "../features/reviews/ReviewCard";
import { money, priceRange, safeExternalUrl, safeReturnTo } from "../shared/format";

export function PlaceDetailPage() {
  const { slug = "" } = useParams();
  const { user } = useAuth(),
    location = useLocation();
  const detail = useResource(
    useCallback(
      (signal) => placesApi.place(slug, signal),
      [slug, user?.id],
    ),
    true,
  );
  const [params, setParams] = useSearchParams();
  const page = positiveInt(params.get("reviews"));
  const placeId = detail.data?.id,
    showReviews = detail.data?.status === 1 && !detail.data.isDemo;
  const reviews = useResource(
    useCallback(
      (signal) =>
        placeId && showReviews
          ? reviewsApi.reviews(placeId, page, signal)
          : Promise.resolve(null),
      [placeId, showReviews, page],
    ),
  );
  const [formVersion, resetForm] = useState(0);
  const tilt = useTilt(2);
  useEffect(() => {
    if (!placeId || location.hash !== "#viet-danh-gia") return;
    document.getElementById("viet-danh-gia")?.scrollIntoView({ block: "start" });
  }, [placeId, location.hash]);
  useEffect(() => {
    if (reviews.data && page > Math.max(1, reviews.data.totalPages))
      setParams(
        { reviews: String(Math.max(1, reviews.data.totalPages)) },
        { replace: true },
      );
  }, [reviews.data, page, setParams]);
  const changePage = (value) => {
    setParams(value === 1 ? {} : { reviews: String(value) });
    document.getElementById("reviews")?.scrollIntoView({ block: "start" });
  };
  const changed = () => {
    reviews.retry();
    detail.retry();
  };
  if (detail.loading && !detail.data)
    return (
      <div className="container page-space">
        <LoadingCards count={3} />
      </div>
    );
  if (detail.error && !detail.data)
    return (
      <div className="container page-space">
        <Link className="back-link" to="/">
          ← Quay lại khám phá
        </Link>
        <ErrorState error={detail.error} onRetry={detail.retry} />
      </div>
    );
  const place = detail.data;
  if (!place || place.status !== 1)
    return (
      <div className="container page-space">
        <EmptyState
          title="Quán chưa được công khai"
          description="Địa điểm này hiện chưa có thông tin công khai."
        >
          <Link to="/" className="button primary">
            Khám phá quán khác
          </Link>
        </EmptyState>
      </div>
    );
  const destination =
    place.latitude != null && place.longitude != null
      ? `${place.latitude},${place.longitude}`
      : place.address;
  const userReviewCount = reviews.data?.totalCount ?? place.reviewCount;
  const mapLink = safeExternalUrl(place.googleMapsUrl);
  const sourceUrl = safeExternalUrl(place.sourceUrl);
  const photoSourceUrl = safeExternalUrl(place.photoSourceUrl);
  const mapsEmbedKey = import.meta.env.VITE_GOOGLE_MAPS_EMBED_API_KEY?.trim();
  const mapsEmbedUrl = mapsEmbedKey
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(mapsEmbedKey)}&q=${encodeURIComponent(destination)}`
    : null;
  const from = safeReturnTo(
    typeof location.state?.from === "string" ? location.state.from : null,
  );
  return (
    <div className="container page-space">
      <div className="detail-toolbar">
        <Link className="detail-back-link" to={from} state={{ preserveScroll: true }}>
          <span className="detail-back-icon"><Icon name="arrowLeft" size={17} /></span>
          Quay lại danh sách
        </Link>
        <SaveButton place={place} label />
      </div>
      <section className="detail-hero">
        <div className="detail-photo depth-card" {...tilt}>
          <Photo src={place.coverImageUrl} alt={place.name} priority />
        </div>
        <div className="detail-intro">
          <span className="eyebrow">{place.categoryName}</span>
          <h1>{place.name}</h1>
          <div className="detail-rating">
            <Icon name="star" />
            <strong>
              {place.reviewCount
                ? place.averageRating.toFixed(1)
                : "Chưa có điểm từ người dùng"}
            </strong>
            <a href="#reviews">
              {userReviewCount} đánh giá cộng đồng
            </a>
          </div>
          <p>
            <Icon name="pin" size={18} />
            {place.areaName}
          </p>
          <div className="detail-price">
            {place.sourceUrl && place.priceMax === 0 ? "Chưa có giá" : priceRange(place.priceMin, place.priceMax)}
            <small>{place.isDemo ? "Khoảng giá minh họa" : "Khoảng giá tham khảo"}</small>
          </div>
          {place.isDemo && (
            <p className="place-data-note">
              Thông tin địa điểm và thực đơn trong hồ sơ này là dữ liệu minh họa.
            </p>
          )}
        </div>
      </section>
      <div className="detail-columns">
        <div>
          <section className="detail-section">
            <span className="eyebrow">Một chút về quán</span>
            <h2>Góc ăn quen quanh Làng</h2>
            <p className="description-text">
              {place.description || "Quán chưa cập nhật phần giới thiệu."}
            </p>
          </section>
          <section className="detail-section">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Lên món thôi</span>
                <h2>{place.isDemo ? "Thực đơn minh họa" : "Thực đơn tham khảo"}</h2>
              </div>
              <Icon name="fork" />
            </div>
            {place.menuItems.length ? (
              <div className="menu-list">
                {place.menuItems.map((item) => (
                  <div className="menu-item" key={item.id}>
                    <div>
                      <h3>{item.name}</h3>
                      {item.note && <p>{item.note}</p>}
                    </div>
                    <strong>{place.sourceUrl && item.price === 0 ? "Chưa có giá" : money(item.price)}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">Quán chưa cập nhật thực đơn.</p>
            )}
          </section>
          <section className="detail-section" id="reviews" aria-labelledby="place-reviews-title">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Ăn rồi, kể lại</span>
                <h2 id="place-reviews-title">Đánh giá quán</h2>
              </div>
            </div>
            {!place.isDemo && (
              <div className="review-card place-review-composer" id="viet-danh-gia">
                <h3>Viết đánh giá của bạn</h3>
                {user ? (
                  <ReviewForm
                    key={`${place.id}-${user.id}-${formVersion}`}
                    placeId={place.id}
                    onSaved={() => {
                      resetForm((version) => version + 1);
                      if (page !== 1) changePage(1);
                      changed();
                    }}
                  />
                ) : (
                  <Link
                    className="button secondary"
                    to={`/dang-nhap?next=${encodeURIComponent(location.pathname + "#viet-danh-gia")}`}
                  >
                    Đăng nhập để đánh giá <Icon name="arrow" size={17} />
                  </Link>
                )}
              </div>
            )}
            <div className="review-list">
              {!place.isDemo && (
                reviews.loading ? (
                  <p role="status" className="loading-text">Đang tải đánh giá do người dùng đăng…</p>
                ) : reviews.error ? (
                  <ErrorState error={reviews.error} onRetry={reviews.retry} />
                ) : reviews.data?.items.length ? (
                  reviews.data.items.map((review) => (
                    <ReviewCard
                      key={`${review.id}-${review.updatedAt}`}
                      review={review}
                      onChanged={changed}
                    />
                  ))
                ) : (
                  <p className="place-review-note">Quán chưa có bài đánh giá do người dùng đăng.</p>
                )
              )}
            </div>
            {!place.isDemo && reviews.data && (
              <Pagination page={page} totalPages={reviews.data.totalPages} onChange={changePage} />
            )}
          </section>
        </div>
        <aside className="detail-sidebar">
          <span className="eyebrow">Trước khi ghé quán</span>
          <h2>Thông tin hữu ích</h2>
          <div className="info-line">
            <Icon name="clock" />
            <div>
              <h3>Giờ mở cửa</h3>
              <p>{place.openingHours || "Chưa cập nhật"}</p>
            </div>
          </div>
          <div className="info-line">
            <Icon name="pin" />
            <div>
              <h3>Địa chỉ</h3>
              <p>{place.address}</p>
            </div>
          </div>
          {!place.isDemo && <a
            className="button primary"
            href={mapLink || (sourceUrl
              ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.name}, ${place.address}`)}`
              : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {sourceUrl && !mapLink ? "Tìm trên Google Maps" : "Mở Google Maps"}
            <Icon name="arrow" size={17} />
          </a>}
          {!place.isDemo && (mapsEmbedUrl ? (
            <iframe className="place-map-embed" title={`Bản đồ vị trí ${place.name}`} src={mapsEmbedUrl} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
          ) : (
            <p className="map-embed-note">Bản đồ nhúng cần Maps Embed API key; link chỉ đường dùng tọa độ đã lưu của quán.</p>
          ))}
          {sourceUrl && sourceUrl !== photoSourceUrl && (
            <p className="sidebar-note">
              <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
                {place.isDemo ? "Tham khảo ý tưởng thực đơn" : "Xem nguồn công khai"}
              </a>
            </p>
          )}
          {photoSourceUrl && (
            <p className="sidebar-note">
              <a href={photoSourceUrl} target="_blank" rel="noopener noreferrer">
                {photoSourceUrl === sourceUrl ? "Xem thông tin và ảnh tại nguồn" : "Xem ảnh tại nguồn"}
              </a>
            </p>
          )}
          <p className="sidebar-note">
            {place.isDemo ? "Giờ mở cửa là thông tin minh họa."
              : "Thông tin công khai có thể đã thay đổi. Hãy xác nhận trước khi ghé."}
          </p>
        </aside>
      </div>
    </div>
  );
}
