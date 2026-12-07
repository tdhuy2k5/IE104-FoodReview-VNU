import { Link } from "react-router-dom";

export function Brand({ footer = false }) {
  return (
    <Link className="brand" to="/" aria-label="Foodie Review, về trang chủ">
      <span className="brand-copy">
        {footer ? (
          <strong className="brand-solo">FOODIE REVIEW</strong>
        ) : (
          <span className="brand-word">
            <strong>FOODIE</strong>
            <b>REVIEW</b>
          </span>
        )}
        <small>
          {footer
            ? "Cẩm nang ẩm thực sinh viên quanh ĐHQG TP.HCM."
            : "ĐHQG TP.HCM · Làng Đại học"}
        </small>
      </span>
    </Link>
  );
}
