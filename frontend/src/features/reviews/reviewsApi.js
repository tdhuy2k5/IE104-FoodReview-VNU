import { ApiError, json, request } from "../../shared/api/http";
export const reviewsApi = {
  reviews: (placeId, page, signal, reviewId) =>
    request(
      `/reviews/place/${placeId}?page=${page}&pageSize=5${reviewId ? `&reviewId=${reviewId}` : ""}`,
      { signal },
    ),
  myReviews: (page, signal) =>
    request(`/reviews/my?page=${page}&pageSize=5`, { signal }),
  /** @returns {Promise<import("./reviewTypes.js").Review | null>} */
  featuredForPlace: async (placeId, signal) => {
    try {
      const reviews = await request(`/reviews/featured?placeId=${encodeURIComponent(placeId)}`, { signal });
      return reviews.find((review) => review.placeId === placeId) ?? null;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      // Older backends only expose the public reviews, newest first.
      const listPath = `/reviews/place/${encodeURIComponent(placeId)}?pageSize=1&page=`;
      const newest = await request(`${listPath}1`, { signal });
      const oldest = newest.totalPages > 1
        ? await request(`${listPath}${newest.totalPages}`, { signal }) : newest;
      return oldest.items[0] ?? null;
    }
  },
  communityReviews: (page, filter, signal) => {
    const options = filter === "photos" ? "&withPhotos=true" : filter === "five" ? "&fiveStars=true" : "";
    return request(`/reviews/community?page=${page}${options}`, { signal });
  },
  createReview: (placeId, body) =>
    request(`/reviews/place/${placeId}`, {
      method: "POST",
      body: json(body),
    }),
  updateReview: (id, body) =>
    request(`/reviews/${id}`, { method: "PUT", body: json(body) }),
  deleteReview: (id) =>
    request(`/reviews/${id}`, { method: "DELETE" }),
  reviewReactions: (target, signal) =>
    request(`/review-reactions/${encodeURIComponent(target)}`, { signal }),
  setReviewReaction: (target, reaction) =>
    request(`/review-reactions/${encodeURIComponent(target)}`, {
      method: "PUT",
      body: json({ reaction }),
    }),
  replies: (id, page, signal) =>
    request(`/review-replies/${encodeURIComponent(id)}?page=${page}`, { signal }),
  createReply: (id, content) =>
    request(`/review-replies/${encodeURIComponent(id)}`, {
      method: "POST",
      body: json({ content }),
    }),
  deleteReply: (id) =>
    request(`/review-replies/${id}`, { method: "DELETE" }),
};
