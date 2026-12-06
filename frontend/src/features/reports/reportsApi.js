import { json, request } from "../../shared/api/http";
export const reportsApi = {
  report: (id, reason, description) =>
    request(`/reviews/${id}/report`, {
      method: "POST",
      body: json({ reviewId: id, reason, description }),
    }),
  myReports: (page, signal) =>
    request(`/my-reports?page=${page}`, { signal }),
};
