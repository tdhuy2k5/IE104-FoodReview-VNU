import { useCallback, useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { placesApi } from "../features/places/placesApi";
import { googleMapsAction, placeMapEmbed, publicPlaceSource } from "../features/places/placeSources";
import { reviewsApi } from "../features/reviews/reviewsApi";
import { useResource } from "../shared/hooks/useResource";
import { positiveInt } from "../features/places/usePlaceFilters";
import { useTilt } from "../shared/hooks/useTilt";
import { useAuth } from "../features/account/AuthContext";
import { Icon } from "../shared/ui/Icon";
import { isFoodIllustration, isLocalVenuePhoto, Photo } from "../shared/ui/Photo";
import {
  EmptyState,
  ErrorState,
  LoadingCards,
} from "../shared/ui/States";
import { Pagination } from "../shared/ui/Pagination";
import { SaveButton } from "../features/places/RestaurantCard";
import { ReviewForm } from "../features/reviews/ReviewForm";
import { ReviewCard } from "../features/reviews/ReviewCard";
import { priceRange, safeReturnTo } from "../shared/format";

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
  const linkedId = Number(location.hash.match(/^#danh-gia-([1-9]\d{0,9})$/)?.[1]);
  const linkedReviewId = linkedId <= 2_147_483_647 ? linkedId : null;
  const placeId = detail.data?.id,
    showReviews = detail.data?.status === 1;
  const reviews = useResource(
    useCallback(
      (signal) =>
        placeId && showReviews
          ? reviewsApi.reviews(placeId, page, signal, linkedReviewId)
          : Promise.resolve(null),
      [placeId, showReviews, page, linkedReviewId],
    ),
  );
  const [formVersion, resetForm] = useState(0);
  const tilt = useTilt(2);
  useEffect(() => {
    if (!placeId || location.hash !== "#viet-danh-gia") return;
    document.getElementById("viet-danh-gia")?.scrollIntoView({ block: "start" });
  }, [placeId, location.hash]);
  useEffect(() => {
    if (!linkedReviewId || !reviews.data) return;
    const target = document.getElementById(`danh-gia-${linkedReviewId}`);
    target?.focus({ preventScroll: true });
    (target ?? document.getElementById("reviews"))?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [linkedReviewId, reviews.data]);
  useEffect(() => {
    if (!linkedReviewId && reviews.data && page > Math.max(1, reviews.data.totalPages))
      setParams(
        { reviews: String(Math.max(1, reviews.data.totalPages)) },
        { replace: true, state: location.state },
      );
  }, [linkedReviewId, reviews.data, page, setParams, location.state]);
  const changePage = (value) => {
    setParams(value === 1 ? {} : { reviews: String(value) }, { state: location.state });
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
  const map = googleMapsAction(place);
  const userReviewCount = reviews.data?.totalCount ?? place.reviewCount;
  const sourceUrl = publicPlaceSource(place.sourceUrl);
  const photoSourceUrl = isFoodIllustration(place.coverImageUrl)
    ? null
    : publicPlaceSource(place.photoSourceUrl);
  const mainMenu = place.menuItems.filter((item) => !item.isAddOn);
  const addOns = place.menuItems.filter((item) => item.isAddOn);
  const priceRangeSourceUrl = publicPlaceSource(place.priceRangeSourceUrl);
  const mapsEmbedKey = import.meta.env.VITE_GOOGLE_MAPS_EMBED_API_KEY?.trim();
  const mapsEmbed = placeMapEmbed(place, mapsEmbedKey);
  const from = safeReturnTo(
    typeof location.state?.from === "string" ? location.state.from : null,
  );
  const fromCommunity = from.split("?")[0] === "/cong-dong";
  return (
    <div className="container page-space">
      <div className="detail-toolbar">
        <Link className="detail-back-link" to={from} state={{ preserveScroll: true }}>
          <span className="detail-back-icon"><Icon name="arrowLeft" size={17} /></span>
          {fromCommunity ? "Quay lại cộng đồng" : "Quay lại danh sách"}
        </Link>
        <SaveButton place={place} label />
      </div>
      <section className="detail-hero">
        <div className="detail-photo depth-card" {...tilt}>
          <Photo src={place.coverImageUrl} alt={place.name} priority />
          {!place.coverImageUrl && photoSourceUrl && (
            <a className="detail-photo-source button secondary" href={photoSourceUrl}
              target="_blank" rel="noopener noreferrer">
              Xem ảnh của quán <Icon name="arrow" size={16} />
            </a>
          )}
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
              {userReviewCount > 0 ? `${userReviewCount} đánh giá ${place.isDemo ? "mẫu" : "cộng đồng"}` : "Chưa có đánh giá"}
            </a>
          </div>
          <p>
            <Icon name="pin" size={18} />
            {place.areaName}
          </p>
          <div className="detail-price">
            {place.priceMax > 0 ? priceRange(place.priceMin, place.priceMax) : "Chưa có giá"}
            {place.priceMax > 0 && (
              <small>{place.isDemo ? "Khoảng giá minh họa"
                : place.priceRangeFromMenu ? "Giá theo thực đơn" : "Khoảng giá tham khảo"}</small>
            )}
            {place.priceRangeNote && <p className="price-range-note">{place.priceRangeNote}</p>}
            {place.priceRangeSourceUrl && !priceRangeSourceUrl && (
              <p className="price-range-note">Trang lưu trữ hiện không mở được. Giá có thể đã thay đổi.</p>
            )}
            {priceRangeSourceUrl && (
              <a className="menu-price-source" href={priceRangeSourceUrl} target="_blank" rel="noopener noreferrer">
                {place.priceRangeFromMenu ? "Xem thực đơn gốc" : "Nguồn khoảng giá"}
              </a>
            )}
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
                <h2>{place.isDemo ? "Thực đơn minh họa" : "Thực đơn"}</h2>
              </div>
              <Icon name="fork" />
            </div>
            {place.menuItems.length ? (
              <>
                {mainMenu.length > 0 && <MenuList items={mainMenu} />}
                {addOns.length > 0 && (
                  <>
                    <h3 className="menu-group-title">Món thêm</h3>
                    <MenuList items={addOns} />
                  </>
                )}
              </>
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
                      if (page !== 1 || linkedReviewId) changePage(1);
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
            {linkedReviewId && reviews.data && !reviews.data.items.some((review) => review.id === linkedReviewId) && (
              <p className="place-review-note">Bài đánh giá trong liên kết hiện không còn hiển thị.</p>
            )}
            <div className="review-list">
              {reviews.loading ? (
                <p role="status" className="loading-text">Đang tải đánh giá…</p>
              ) : reviews.error ? (
                <ErrorState error={reviews.error} onRetry={reviews.retry} />
              ) : reviews.data?.items.length ? (
                reviews.data.items.map((review) => (
                  <ReviewCard key={`${review.id}-${review.updatedAt}`}
                    review={place.isDemo ? { ...review, isSample: true } : review}
                    onChanged={changed} />
                ))
              ) : (
                <p className="place-review-note">{place.isDemo
                  ? "Quán chưa có đánh giá mẫu." : "Quán chưa có bài đánh giá do người dùng đăng."}</p>
              )}
            </div>
            {reviews.data && (
              <Pagination page={reviews.data.pageIndex} totalPages={reviews.data.totalPages} onChange={changePage} />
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
            href={map.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {map.label}
            <Icon name="arrow" size={17} />
          </a>}
          {!place.isDemo && (
            <section className="place-map-section" aria-label={`Bản đồ ${place.name}`}>
              <h3>Bản đồ</h3>
              {mapsEmbed ? (
                <>
                  <iframe className="place-map-embed" title={`Bản đồ vị trí ${place.name}`} src={mapsEmbed.src} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
                  {mapsEmbed.provider === "OpenStreetMap" && <a className="place-map-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>}
                </>
              ) : <p className="place-map-unavailable">Chưa có tọa độ để hiển thị bản đồ nhúng.</p>}
            </section>
          )}
          {sourceUrl && sourceUrl !== photoSourceUrl && (
            <p className="sidebar-note">
              <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
                {place.isDemo ? "Tham khảo ý tưởng thực đơn" : "Xem nguồn công khai"}
              </a>
            </p>
          )}
          {photoSourceUrl && (
            <p className="sidebar-note">
              {isLocalVenuePhoto(place.coverImageUrl) && new URL(photoSourceUrl).hostname === "thodiadian.com" ? (
                <>
                  Ảnh của <a href={photoSourceUrl} target="_blank" rel="noopener noreferrer">Thổ địa Dĩ An</a>
                  {" · "}<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
                  {" · Bản thu nhỏ WebP"}
                </>
              ) : (
                <a href={photoSourceUrl} target="_blank" rel="noopener noreferrer">
                  {photoSourceUrl === sourceUrl ? "Xem thông tin và ảnh tại nguồn" : "Xem ảnh tại nguồn"}
                </a>
              )}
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

function MenuList({ items }) {
  const ItemHeading = items[0]?.isAddOn ? "h4" : "h3";
  return (
    <div className="menu-list">
      {items.map((item) => {
        const priceSource = publicPlaceSource(item.priceSourceUrl);
        const itemSource = priceSource ?? publicPlaceSource(item.menuSourceUrl);
        const sourceLabel = priceSource ? "Nguồn giá món" : "Nguồn món";
        return (
          <div className="menu-item" key={item.id}>
            <div>
              <ItemHeading>{item.name}</ItemHeading>
              {itemSource && (
                <a className="menu-price-source" href={itemSource} target="_blank" rel="noopener noreferrer"
                  aria-label={`${sourceLabel} của ${item.name}`}>
                  {sourceLabel}
                </a>
              )}
            </div>
            <strong>{item.price > 0 ? priceRange(item.price, item.priceMax ?? item.price) : "Chưa xác minh giá"}</strong>
          </div>
        );
      })}
    </div>
  );
}
