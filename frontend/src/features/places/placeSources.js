import { safeExternalUrl } from "../../shared/format";

export function publicPlaceSource(value) {
  const url = safeExternalUrl(value);
  if (!url) return null;

  // FoodBevg's archive returns a blocking page for visitors. Keep its URL in the catalog for provenance.
  const { hostname } = new URL(url);
  return hostname === "foodbevg.com" || hostname.endsWith(".foodbevg.com") ? null : url;
}

export function googleMapsAction(place) {
  const query = [place.name, place.address].filter(Boolean).join(", ");
  const hasCoordinateData = place.latitude != null || place.longitude != null;
  const latitude = Number(place.latitude);
  const longitude = Number(place.longitude);
  const hasCoordinates = place.latitude != null && place.longitude != null
    && Number.isFinite(latitude) && Number.isFinite(longitude)
    && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
  const coordinates = hasCoordinates
    ? `${latitude},${longitude}`
    : null;
  const storedLink = safeExternalUrl(place.googleMapsUrl);
  const map = storedLink ? new URL(storedLink) : null;
  const fullMapLink = map && ["www.google.com", "google.com"].includes(map.hostname)
    && (map.pathname === "/maps" || map.pathname.startsWith("/maps/"));
  const shortMapLink = map && (map.hostname === "maps.app.goo.gl"
    || (map.hostname === "goo.gl" && map.pathname.startsWith("/maps/")));
  const placeId = fullMapLink ? map.searchParams.get("query_place_id") : null;
  const embedQuery = placeId ? `place_id:${placeId}` : coordinates ?? query;

  if (placeId) {
    const params = new URLSearchParams({ api: "1", destination: query || `place_id:${placeId}`, destination_place_id: placeId });
    return { href: `https://www.google.com/maps/dir/?${params}`, label: "Chỉ đường", embedQuery };
  }
  if (coordinates) {
    const params = new URLSearchParams({ api: "1", destination: coordinates });
    return { href: `https://www.google.com/maps/dir/?${params}`, label: "Chỉ đường", embedQuery };
  }
  if (fullMapLink && map.pathname.startsWith("/maps/dir/") && !hasCoordinateData) {
    return { href: storedLink, label: "Chỉ đường", embedQuery };
  }
  if (!hasCoordinateData && (shortMapLink || (fullMapLink && (map.searchParams.has("cid") || map.pathname.startsWith("/maps/place/"))))) {
    return { href: storedLink, label: "Xem trên Google Maps", embedQuery };
  }
  return {
    href: fullMapLink && !hasCoordinateData ? storedLink : `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query })}`,
    label: "Tìm trên Google Maps",
    embedQuery,
  };
}

export function placeMapEmbed(place, googleMapsEmbedKey = "") {
  const key = googleMapsEmbedKey.trim();
  const map = googleMapsAction(place);
  const latitude = Number(place.latitude);
  const longitude = Number(place.longitude);
  const hasCoordinates = place.latitude != null && place.longitude != null
    && Number.isFinite(latitude) && Number.isFinite(longitude)
    && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
  if (key) {
    return {
      src: `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${encodeURIComponent(map.embedQuery)}`,
      provider: "Google Maps",
      isSearch: !hasCoordinates,
    };
  }

  if (!hasCoordinates) {
    const params = new URLSearchParams({ q: map.embedQuery, output: "embed" });
    return { src: `https://www.google.com/maps?${params}`, provider: "Google Maps", isSearch: true };
  }

  // Match the iframe URL produced by Google Maps' "Share or embed map" flow.
  // This share embed works without an API key; the Embed API v1 path above
  // remains available when the project configures one.
  const coordinates = encodeURIComponent(`${latitude},${longitude}`);
  return {
    src: `https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1s${coordinates}!6i16`,
    provider: "Google Maps",
    isSearch: false,
  };
}
