import { NavLink, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../features/account/AuthContext";
import { Profile } from "../features/account/Profile";
import { SavedPlaces } from "../features/account/SavedPlaces";
import { MyReviews } from "../features/account/MyReviews";
import { MyReports } from "../features/account/MyReports";
import { Icon } from "../shared/ui/Icon";

export function AccountPage({
  tab = "profile",
}) {
  const { user, restoring } = useAuth(),
    location = useLocation();
  if (restoring)
    return (
      <div className="container page-space loading-text" role="status">
        Đang khôi phục phiên đăng nhập…
      </div>
    );
  if (!user)
    return (
      <Navigate
        to={`/dang-nhap?next=${encodeURIComponent(location.pathname + location.search)}`}
        replace
      />
    );
  return (
    <div className="container page-space">
      <div className="page-heading account-heading">
        <span className="eyebrow">Trang cá nhân</span>
        <h1>Chào {user.displayName}.</h1>
        <p>Quán đã lưu, bữa ăn đã kể và những lần khám phá sắp tới.</p>
      </div>
      <div className="account-layout">
        <nav className="account-tabs" aria-label="Các mục trang cá nhân">
          <NavLink end to="/tai-khoan">
            <Icon name="user" />
            Hồ sơ của tôi
          </NavLink>
          <NavLink to="/tai-khoan/quan-da-luu">
            <Icon name="bookmark" />
            Quán đã lưu
          </NavLink>
          <NavLink to="/tai-khoan/danh-gia">
            <Icon name="star" />
            Đánh giá của tôi
          </NavLink>
          <NavLink to="/tai-khoan/bao-cao">
            <Icon name="flag" />
            Báo cáo của tôi
          </NavLink>
        </nav>
        <div className="account-content">
          {tab === "profile" ? (
            <Profile key={user.id} user={user} />
          ) : tab === "saved" ? (
            <SavedPlaces />
          ) : tab === "reviews" ? (
            <MyReviews />
          ) : (
            <MyReports userId={user.id} />
          )}
        </div>
      </div>
    </div>
  );
}
