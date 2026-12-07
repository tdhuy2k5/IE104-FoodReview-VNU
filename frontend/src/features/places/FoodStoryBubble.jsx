import { avatarPresets } from "../../shared/avatarPresets";
import "./FoodStoryBubble.css";

export function FoodStoryBubble({ speaker, children }) {
  const isMit = speaker === "Mít";
  return (
    <div className="food-story-bubble" data-speaker={isMit ? "mit" : "bap"}>
      <img src={avatarPresets[isMit ? "Mít" : "Bắp"]}
        alt="" width="34" height="34" />
      <span><strong>{speaker}</strong><span>{children}</span></span>
    </div>
  );
}
