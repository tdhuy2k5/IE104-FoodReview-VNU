import { Link } from "react-router-dom";

const meta = {
  "com-trua-com-tam": { title: "Cơm trưa & cơm tấm", desc: "Cơm tấm, cơm gà, cơm thố." },
  "bun-pho-mi": { title: "Bún · Phở · Mì", desc: "Bún đậu, phở, mì cay." },
  "an-vat-xien-nuong": { title: "Ăn vặt & xiên nướng", desc: "Bánh tráng, xiên que, lẩu ly." },
  "tra-sua-ca-phe": { title: "Trà sữa & cà phê", desc: "Trà sữa, cà phê, sinh tố." },
  "lau-nuong-sinh-vien": { title: "Lẩu & nướng sinh viên", desc: "Lẩu cá, lẩu gà, đồ nướng." },
  "mon-chay": { title: "Món chay", desc: "Lẩu chay, cơm chay, buffet." },
};

export function CategoryGrid({ categories }) {
  const list = categories.slice(0, 6);
  if (!list.length) return null;
  return (
    <section className="hp-section" aria-label="Danh mục quán ăn">
      <div className="hp-wrap">
        <div className="hp-section-head">
          <span className="hp-eyebrow">Danh mục</span>
          <Link className="hp-link hp-section-link" to="/dia-diem">
            Xem tất cả địa điểm →
          </Link>
        </div>
        <div className="hp-cats">
          {list.map((category, index) => {
            const detail = meta[category.slug] || { title: category.name, desc: "" };
            return (
              <div className="hp-cat" key={category.id}>
                <span className="hp-cat-num">
                  {String(index + 1).padStart(2, "0")}
                  {category.placeCount ? ` · ${category.placeCount} quán` : ""}
                </span>
                <h3>{detail.title}</h3>
                <p>{detail.desc}</p>
                <Link className="hp-link" to={`/dia-diem?category=${category.id}`}>
                  Khám phá →
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
