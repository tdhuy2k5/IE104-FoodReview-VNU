import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
export const sortOptions = [
  { value: "popular", label: "Có đánh giá cộng đồng" },
  { value: "rating", label: "Từ 4 sao" },
  { value: "price_asc", label: "Giá thấp đến cao" },
  { value: "price_desc", label: "Giá cao đến thấp" },
  { value: "newest", label: "Quán mới đăng" },
];
export const budgets = [
  { value: "", label: "Mọi mức giá" },
  { value: "under30", label: "Đến 30.000đ" },
  { value: "30to50", label: "30.000 – 50.000đ" },
  { value: "over50", label: "Từ 50.000đ" },
];
export function positiveInt(value, fallback = 1) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 && n <= 1000000 ? n : fallback;
}
function readSelectedIds(params, key) {
  return [...new Set(params.getAll(key).map((value) => positiveInt(value, 0)).filter(Boolean))].map(String);
}

export function toggleFilterId(ids, id) {
  return ids.includes(id) ? ids.filter((selected) => selected !== id) : [...ids, id];
}

const priceOrders = ["price_asc", "price_desc"];

function readSortOrders(params) {
  const orders = params.getAll("sort").map((value) => value === "community_reviews" ? "popular" : value);
  const valid = [...new Set(orders)].filter((value) =>
    sortOptions.some((option) => option.value === value),
  );
  const firstPrice = valid.find((value) => priceOrders.includes(value));
  return valid.filter((value) => !priceOrders.includes(value) || value === firstPrice);
}

export function updateSortOrders(current, next) {
  const addedPrice = next.find((value) => priceOrders.includes(value) && !current.includes(value));
  const previousPrice = current.find((value) => priceOrders.includes(value));
  if (!addedPrice || !previousPrice) return next;
  return current.map((value) => value === previousPrice ? addedPrice : value);
}

export function readFilters(params) {
  const budget = budgets.some((b) => b.value === params.get("budget"))
    ? params.get("budget") || ""
    : "";
  return {
    search: (params.get("q") || "").slice(0, 200),
    area: readSelectedIds(params, "area"),
    category: readSelectedIds(params, "category"),
    budget,
    sort: readSortOrders(params),
    page: positiveInt(params.get("page")),
  };
}
export function placeQuery(filters) {
  return {
    Search: filters.search,
    AreaIds: filters.area,
    CategoryIds: filters.category,
    SortOrders: filters.sort,
    HasReviews: filters.sort.includes("popular") ? true : undefined,
    MinRating: filters.sort.includes("rating") ? 4 : undefined,
    HasKnownPrice: filters.sort.some((order) => priceOrders.includes(order)) ? true : undefined,
    AddedWithinDays: filters.sort.includes("newest") ? 30 : undefined,
    PageIndex: filters.page,
    PageSize: 6,
    MinPrice:
      filters.budget === "30to50"
        ? 30000
        : filters.budget === "over50"
          ? 50000
          : undefined,
    MaxPrice:
      filters.budget === "under30"
        ? 30000
        : filters.budget === "30to50"
          ? 50000
          : undefined,
  };
}
export function usePlaceFilters() {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params),
    key = params.toString();
  const update = useCallback(
    (changes, resetPage = true) => {
      setParams((previous) => {
        const next = new URLSearchParams(previous);
        if (resetPage) next.delete("page");
        Object.entries(changes).forEach(([key, value]) => {
          next.delete(key);
          if (Array.isArray(value)) {
            value.forEach((item) => next.append(key, item));
          } else if (value) {
            next.set(key, value);
          }
        });
        return next;
      });
    },
    [setParams],
  );
  const clear = () => setParams({});
  return { filters, key, update, clear };
}
