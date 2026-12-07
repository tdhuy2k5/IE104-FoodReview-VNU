import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "../../shared/ui/Icon";
import { HeroScene } from "./HeroScene";

const keywords = ["Cơm tấm", "Bún đậu", "Trà sữa", "Bánh tráng"];

export function HomeHero() {
  const [value, setValue] = useState("");
  const navigate = useNavigate();
  const go = (term = value) => {
    const q = term.trim();
    navigate(q ? `/dia-diem?q=${encodeURIComponent(q)}` : "/dia-diem");
  };
  return (
    <section className="hp-hero">
      <div className="hp-wrap hp-hero-inner">
        <div className="hp-hero-copy">
          <span className="hp-eyebrow">Cẩm nang ẩm thực sinh viên</span>
          <h1>
            Quanh Làng,
            <span className="accent">có gì ngon?</span>
          </h1>
          <p className="hp-hero-lede">
            Khám phá Làng Đại học theo cách của bạn. Đọc đánh giá thật, lưu quán
            ruột và chia sẻ bữa ăn của bạn.
          </p>
          <form
            className="hp-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              go();
            }}
          >
            <input
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="Tìm quán, món ăn hoặc khu vực"
              aria-label="Tìm quán, món ăn hoặc khu vực"
              maxLength={120}
            />
            <button type="submit" aria-label="Tìm kiếm">
              <Icon name="arrow" size={20} />
            </button>
          </form>
          <div className="hp-quick">
            {keywords.map((word, index) => (
              <span key={word}>
                <button type="button" onClick={() => go(word)}>
                  {word}
                </button>
                {index < keywords.length - 1 && <span className="dot"> · </span>}
              </span>
            ))}
          </div>
        </div>
        <div className="hp-hero-media">
          <div className="hp-arch">
            <HeroScene />
          </div>
          <p className="hp-hero-caption">
            <strong>55 quán</strong>
            <span>· 6 khu vực quanh Làng</span>
          </p>
        </div>
      </div>
    </section>
  );
}
