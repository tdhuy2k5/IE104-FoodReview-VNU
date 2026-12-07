import { query, request } from "../../shared/api/http";

function listPlaces(params, signal) {
  return request(`/places?${query(params)}`, { signal });
}

export const placesApi = {
  areas: (signal) => request("/areas", { signal }),
  categories: (signal) => request("/categories", { signal }),
  places: listPlaces,
  allPlaces: async (signal) => {
    const places = new Map();
    for (let page = 1; ; page++) {
      const result = await listPlaces({ PageIndex: page, PageSize: 100 }, signal);
      for (const place of result.items) places.set(place.id, place);
      if (page >= result.totalPages) return [...places.values()];
    }
  },
  /** @returns {Promise<import("./placeTypes.js").PlaceDetail>} */
  place: (slug, signal) =>
    request(`/places/slug/${encodeURIComponent(slug)}`, {
      signal,
    }),
};
