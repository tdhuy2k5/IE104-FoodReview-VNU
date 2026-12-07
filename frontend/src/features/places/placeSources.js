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
  const coordinates = Number.isFinite(place.latitude) && Number.isFinite(place.longitude)
    ? `${place.latitude},${place.longitude}`
    : null;
  const storedLink = safeExternalUrl(place.googleMapsUrl);
  const map = storedLink ? new URL(storedLink) : null;
  const fullMapLink = map && ["www.google.com", "google.com"].includes(map.hostname)
    && (map.pathname === "/maps" || map.pathname.startsWith("/maps/"));
  const shortMapLink = map && (map.hostname === "maps.app.goo.gl"
    || (map.hostname === "goo.gl" && map.pathname.startsWith("/maps/")));
  const placeId = fullMapLink ? map.searchParams.get("query_place_id") : null;
  const embedQuery = placeId ? `place_id:${placeId}` : coordinates ?? query;

  if (fullMapLink && map.pathname.startsWith("/maps/dir/")) {
    return { href: storedLink, label: "Chỉ đường", embedQuery };
  }
  if (coordinates || placeId) {
    const params = new URLSearchParams({ api: "1", destination: coordinates ?? query });
    if (placeId) params.set("destination_place_id", placeId);
    return { href: `https://www.google.com/maps/dir/?${params}`, label: "Chỉ đường", embedQuery };
  }
  if (shortMapLink || (fullMapLink && (map.searchParams.has("cid") || map.pathname.startsWith("/maps/place/")))) {
    return { href: storedLink, label: "Xem trên Google Maps", embedQuery };
  }
  return {
    href: fullMapLink ? storedLink : `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query })}`,
    label: "Tìm trên Google Maps",
    embedQuery,
  };
}

export function placeMapEmbed(place, googleMapsEmbedKey = "") {
  const key = googleMapsEmbedKey.trim();
  const map = googleMapsAction(place);
  if (key) {
    return {
      src: `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${encodeURIComponent(map.embedQuery)}`,
      provider: "Google Maps",
    };
  }

  const latitude = place.latitude;
  const longitude = place.longitude;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  // Match the iframe URL produced by Google Maps' "Share or embed map" flow.
  // This share embed works without an API key; the Embed API v1 path above
  // remains available when the project configures one.
  const coordinates = encodeURIComponent(`${latitude},${longitude}`);
  return {
    src: `https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1s${coordinates}!6i16`,
    provider: "Google Maps",
  };
}
