import { useCallback } from "react";
import { placesApi } from "../features/places/placesApi";
import { useResource } from "../shared/hooks/useResource";
import { HomeHero } from "../features/home/HomeHero";
import { BudgetBar } from "../features/home/BudgetBar";
import { CategoryGrid } from "../features/home/CategoryGrid";
import { PlacesShowcase } from "../features/home/PlacesShowcase";
import { AssistantTeaser } from "../features/home/AssistantTeaser";
import { FeaturedBook } from "../features/reviews/FeaturedBook";
import { loadFeaturedReviews } from "../features/reviews/FeaturedReviews";
import "../features/home/home.css";

export function HomePage() {
  const lookups = useResource(
    useCallback(async (signal) => {
      const [categories, places] = await Promise.all([
        placesApi.categories(signal),
        placesApi.places(
          { SortBy: "rating", PageIndex: 1, PageSize: 6 },
          signal,
        ),
      ]);
      return { categories, places };
    }, []),
  );
  const featured = useResource(
    useCallback((signal) => loadFeaturedReviews(signal, 9), []),
  );
  const placeList = lookups.data?.places;
  const categories = lookups.data?.categories || [];

  return (
    <>
      <HomeHero />
      <BudgetBar />
      <CategoryGrid categories={categories} />
      {placeList?.items?.length ? (
        <PlacesShowcase places={placeList.items} total={placeList.totalCount} />
      ) : null}
      <FeaturedBook
        entries={featured.data?.items || []}
        loading={featured.loading}
      />
      <AssistantTeaser />
    </>
  );
}
