import { Link, Navigate, useLocation } from "react-router-dom";
import { Hero } from "../features/places/Hero";
import { placesApi } from "../features/places/placesApi";
import { RestaurantCard } from "../features/places/RestaurantCard";
import { FeaturedReviews } from "../features/reviews/FeaturedReviews";
import { useResource } from "../shared/hooks/useResource";
import { Icon } from "../shared/ui/Icon";
import { EmptyState, ErrorState, LoadingCards } from "../shared/ui/States";

const quickFoods = ["Cơm tấm", "Trà sữa", "Bún bò", "Ăn vặt"];
const legacyFilterKeys = ["q", "area", "category", "budget", "sort", "page"];
const highlightCount = 6;

function loadHighlights(signal) {
  return placesApi.places({ PageIndex: 1, PageSize: highlightCount }, signal);
}

function HomeHighlights() {
  const highlights = useResource(loadHighlights);

  return (
    <section className="container results-section home-highlights" id="places-results" aria-labelledby="places-results-title">
      <div className="section-heading places-heading">
        <h2 id="places-results-title">Các quán nổi bật</h2>
        <div className="quick-search">
          <span>Thèm gì hôm nay?</span>
          {quickFoods.map((food) => (
            <Link key={food} to={`/dia-diem?${new URLSearchParams({ q: food })}#places-results`}>
              {food}<Icon name="arrow" size={13} />
            </Link>
          ))}
        </div>
      </div>
      {highlights.loading ? <LoadingCards count={highlightCount} />
        : highlights.error ? <ErrorState error={highlights.error} onRetry={highlights.retry} />
        : highlights.data?.items.length ? (
          <div className="restaurant-grid">
            {highlights.data.items.map((place, index) => (
              <RestaurantCard key={place.id} place={place} priority={index === 0} />
            ))}
          </div>
        ) : <EmptyState title="Chưa có quán nổi bật" />}
      <div className="home-highlights-footer">
        <Link className="button primary" to="/dia-diem#places-results">
          Xem tất cả quán <Icon name="arrow" size={17} />
        </Link>
      </div>
    </section>
  );
}

export function HomePage() {
  const { search, hash } = useLocation();
  const filters = new URLSearchParams(search);
  if (legacyFilterKeys.some((key) => filters.has(key))) {
    return <Navigate replace to={{ pathname: "/dia-diem", search, hash }} />;
  }

  return (
    <>
      <Hero />
      <HomeHighlights />
      <FeaturedReviews />
    </>
  );
}
