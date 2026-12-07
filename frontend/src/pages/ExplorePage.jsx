import { useCallback, useEffect, useState } from "react";
import { placesApi } from "../features/places/placesApi";
import { useResource } from "../shared/hooks/useResource";
import { budgets, sortOptions, placeQuery, toggleFilterId, usePlaceFilters } from "../features/places/usePlaceFilters";
import { FilterPanel } from "../features/places/FilterPanel";
import { RestaurantCard } from "../features/places/RestaurantCard";
import { Pagination } from "../shared/ui/Pagination";
import {
  EmptyState,
  ErrorState,
  LoadingCards,
} from "../shared/ui/States";
import { Icon } from "../shared/ui/Icon";

export function ExplorePage() {
  const { filters, key, update, clear } = usePlaceFilters();
  const [filterOpen, setFilterOpen] = useState(false);
  const lookup = useResource(
    useCallback(async (signal) => {
      const [areas, categories] = await Promise.all([
        placesApi.areas(signal),
        placesApi.categories(signal),
      ]);
      return { areas, categories };
    }, []),
  );
  const places = useResource(
    useCallback(
      (signal) => placesApi.places(placeQuery(filters), signal),
      [key],
    ),
  );
  const activeCount = filters.area.length + filters.category.length
    + Number(Boolean(filters.budget)) + filters.sort.length;
  useEffect(() => {
    if (places.data && filters.page > Math.max(1, places.data.totalPages))
      update({ page: String(Math.max(1, places.data.totalPages)) }, false);
  }, [places.data, filters.page, update]);
  const pageChange = (page) => {
    update({ page: String(page) }, false);
    document
      .getElementById("places-results")
      ?.scrollIntoView({ block: "start", behavior: "instant" });
  };
  const selectedChips = [
    ...filters.area.map((id) => ({
      key: "area", id,
      label: lookup.data?.areas.find((area) => String(area.id) === id)?.name ?? `Khu vực ${id}`,
    })),
    ...filters.category.map((id) => ({
      key: "category", id,
      label: lookup.data?.categories.find((category) => String(category.id) === id)?.name ?? `Danh mục ${id}`,
    })),
    ...filters.sort.map((id, index) => ({
      key: "sort", id, priority: index + 1,
      label: sortOptions.find((option) => option.value === id)?.label,
    })),
    { key: "q", label: filters.search },
    { key: "budget", label: filters.budget ? budgets.find((budget) => budget.value === filters.budget)?.label : "" },
  ].filter(({ label }) => label);
  return (
    <>
      <div className="container places-banner">
        <header className="participation-hero participation-hero-dark participation-hero-places">
          <div className="participation-hero-copy">
            <h1>Địa điểm</h1>
            <p>Tìm quán quanh KTX Khu A, Khu B và các trường trong Làng Đại học.</p>
          </div>
          <figure className="participation-hero-image">
            <img src="/images/participation/places.jpg"
              alt="Sinh viên chibi mở bản đồ tìm các quán ăn quanh trường"
              width="1536" height="1024" />
          </figure>
        </header>
      </div>
      <section className="container results-section location-results" id="places-results" aria-labelledby="places-results-title">
        <div className="section-heading places-heading">
          <div>
            <h2 id="places-results-title">Danh sách quán</h2>
            {places.data && <p>{places.data.totalCount} quán phù hợp · Giá hiển thị là giá tham khảo</p>}
          </div>
          <button type="button" className="button primary filter-trigger" onClick={() => setFilterOpen(true)} aria-haspopup="dialog"
            aria-description={activeCount > 0 ? `${activeCount} lựa chọn đang áp dụng` : undefined}>
            <Icon name="filter" size={18} />
            Bộ lọc
            {activeCount > 0 && <span className="filter-count" aria-hidden="true">{activeCount}</span>}
          </button>
        </div>
        {selectedChips.length > 0 && (
          <div className="filter-chips" aria-label="Bộ lọc đang áp dụng">
            {selectedChips.map(({ key, id, label, priority }) => (
              <button
                key={id ? `${key}-${id}` : key}
                onClick={() => update({ [key]: id ? toggleFilterId(filters[key], id) : "" })}
                aria-label={`Bỏ bộ lọc ${label}`}
              >
                {priority ? `${priority}. ${label}` : label}
                <Icon name="close" size={13} />
              </button>
            ))}
            <button className="clear-filters" onClick={clear}>
              Xóa tất cả
            </button>
          </div>
        )}
        <div aria-busy={places.loading}>
          {places.loading ? (
            <LoadingCards />
          ) : places.error ? (
            <ErrorState error={places.error} onRetry={places.retry} />
          ) : places.data?.items.length ? (
            <>
              <div className="restaurant-grid">
                {places.data.items.map((place, index) => (
                  <RestaurantCard
                    key={place.id}
                    place={place}
                    priority={index === 0}
                  />
                ))}
              </div>
              <div className="pagination-summary">
                <span>
                  Trang {places.data.pageIndex} /{" "}
                  {Math.max(1, places.data.totalPages)} · Hiển thị{" "}
                  {places.data.items.length} / {places.data.totalCount} quán
                </span>
                <Pagination
                  page={filters.page}
                  totalPages={places.data.totalPages}
                  onChange={pageChange}
                />
              </div>
            </>
          ) : (
            <EmptyState
              title="Chưa tìm thấy quán hợp ý"
              description="Thử một món khác hoặc nới rộng khu vực, khoảng giá nhé."
            >
              <button className="button primary" onClick={clear}>
                Xóa bộ lọc
              </button>
            </EmptyState>
          )}
        </div>
      </section>
      {filterOpen &&
        (lookup.data ? (
          <FilterPanel
            filters={filters}
            areas={lookup.data.areas}
            categories={lookup.data.categories}
            onApply={update}
            onClose={() => setFilterOpen(false)}
          />
        ) : (
          <div className="filter-status">
            <button
              className="icon-button"
              aria-label="Đóng thông báo bộ lọc"
              onClick={() => setFilterOpen(false)}
            >
              <Icon name="close" />
            </button>
            {lookup.error ? (
              <ErrorState error={lookup.error} onRetry={lookup.retry} />
            ) : (
              <p role="status">Đang tải danh mục và khu vực…</p>
            )}
          </div>
        ))}
    </>
  );
}
