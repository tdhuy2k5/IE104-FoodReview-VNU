import { FoodStoryBubble } from "./FoodStoryBubble";
import "./FoodStory.css";

export function FoodStory() {
  return (
    <figure className="hero-art food-story">
      <FoodStoryBubble speaker="Mít">Tan học ghé ăn bún nha!</FoodStoryBubble>
      <div className="food-story-scene">
        <div className="food-story-plate" aria-hidden="true" />
        <div className="food-story-shadow" aria-hidden="true" />
        <div className="food-story-dish">
          <img
            src="/images/participation/bun-bo.webp"
            alt="Tô bún bò chibi có hai nửa trứng làm mắt và một nụ cười"
            width="1120"
            height="747"
            fetchPriority="high"
          />
        </div>
        <svg className="food-story-steam" viewBox="0 0 150 100" aria-hidden="true">
          <path d="M36 91C8 71 55 56 34 31c-11-12-10-21-2-30" />
          <path d="M77 96c25-22-23-42-2-65 7-8 11-18 4-29" />
          <path d="M116 90c-16-17 20-29 4-49-8-10-7-19 2-28" />
        </svg>
      </div>
      <FoodStoryBubble speaker="Bắp">Chốt! Nhớ gọi thêm rau thơm.</FoodStoryBubble>
    </figure>
  );
}
