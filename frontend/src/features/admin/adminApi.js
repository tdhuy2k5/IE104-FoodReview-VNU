import { ApiError, json, request } from "../../shared/api/http";
export const adminApi = {
  adminReports: async (signal) => {
    const [reviews, automatic] = await Promise.all([
      request("/admin/reports", { signal }),
      request("/admin/reports/automatic", { signal }).catch((error) => {
        if (error instanceof ApiError && error.status === 404) return [];
        throw error;
      }),
    ]);
    return [
      ...reviews.map((item) => ({ ...item, kind: "review" })),
      ...automatic.map((item) => ({ ...item, kind: "automatic" })),
    ].sort((a, b) => Number(a.status !== 0) - Number(b.status !== 0) ||
      Date.parse(b.createdAt) - Date.parse(a.createdAt));
  },
  resolveReport: (kind, id, status, hideReview = false) =>
    request(`/admin/reports/${kind === "automatic" ? "automatic/" : ""}${id}/resolve`, {
      method: "PUT",
      body: json({ status, hideReview }),
    }),
  adminUsers: (signal) => request("/admin/users", { signal }),
  setAdminUserStatus: (id, status) =>
    request(`/admin/users/${id}/status`, { method: "PUT", body: json({ status }) }),
  adminPlaces: (signal) => request("/admin/places", { signal }),
  setAdminPlaceStatus: (id, status) =>
    request(`/admin/places/${id}/status`, { method: "PUT", body: json({ status }) }),
  adminReviews: (page, signal) =>
    request(`/admin/reviews?page=${page}`, { signal }),
  setAdminReviewStatus: (id, status) =>
    request(`/admin/reviews/${id}/visibility`, { method: "PUT", body: json(status) }),
};
