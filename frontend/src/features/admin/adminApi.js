import { json, request } from "../../shared/api/http";
export const adminApi = {
  adminReports: (signal) => request("/admin/reports", { signal }),
  resolveReport: (id, status, hideReview = false) =>
    request(`/admin/reports/${id}/resolve`, {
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
