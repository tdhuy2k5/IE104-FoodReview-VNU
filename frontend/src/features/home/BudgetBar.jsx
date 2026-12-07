import { Link } from "react-router-dom";

const options = [
  { value: "", label: "Mọi mức giá" },
  { value: "under30", label: "Đến 30.000đ" },
  { value: "30to50", label: "30.000 – 50.000đ" },
  { value: "over50", label: "Từ 50.000đ" },
];

export function BudgetBar() {
  return (
    <section className="hp-budget" aria-label="Lọc theo ngân sách">
      <div className="hp-wrap hp-budget-inner">
        <div className="hp-budget-row">
          <span className="hp-budget-label">Ngân sách</span>
          {options.map((option) => (
            <Link
              key={option.label}
              className={option.value === "" ? "active" : undefined}
              to={option.value ? `/dia-diem?budget=${option.value}` : "/dia-diem"}
            >
              {option.label}
            </Link>
          ))}
        </div>
        <Link className="hp-link" to="/dia-diem">
          Tất cả bộ lọc →
        </Link>
      </div>
    </section>
  );
}
