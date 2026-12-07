import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../features/account/AuthContext";
import { useToast } from "../shared/ui/ToastContext";
import { Icon } from "../shared/ui/Icon";
import { Brand } from "../shared/ui/Brand";
import { FoodAssistant } from "../features/assistant/FoodAssistant";
import { mediaUrl } from "../shared/api/http";
const links = [
  ["/", "Trang chủ"],
  ["/cong-dong", "Cộng đồng"],
  ["/dia-diem", "Địa điểm"],
  ["/lien-he", "Liên hệ"],
];
export function MainLayout() {
  const { user, logout } = useAuth(),
    notify = useToast();
  const [mobile, setMobile] = useState(false),
    [menu, setMenu] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState();
  const menuRef = useRef(null),
    trigger = useRef(null);
  const location = useLocation();
  const avatarUrl = mediaUrl(user?.avatarUrl);
  const avatar = (
    <span className="account-avatar" aria-hidden="true">
      {avatarUrl && avatarUrl !== failedAvatar ? (
        <img src={avatarUrl} alt="" onError={() => setFailedAvatar(avatarUrl)} />
      ) : (
        <Icon name="user" size={17} />
      )}
    </span>
  );
  useEffect(() => {
    setMobile(false);
    setMenu(false);
  }, [location.pathname]);
  useEffect(() => {
    document.getElementById("main-content")?.focus({ preventScroll: true });
    if (!location.search && !location.state?.preserveScroll)
      window.scrollTo({ top: 0, behavior: "instant" });
  }, [location.pathname]);
  useEffect(() => {
    const close = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenu(false);
    };
    const escape = (event) => {
      if (event.key === "Escape") {
        setMobile(false);
        if (menu) trigger.current?.focus();
        setMenu(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);
  return (
    <>
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Brand />
          <nav className="desktop-nav" aria-label="Điều hướng chính">
            {links.map(([url, text]) => (
              <NavLink key={url} to={url} end={url === "/"}>
                {text}
              </NavLink>
            ))}
          </nav>
          <div className="header-actions">
            <button
              type="button"
              className="icon-button mobile-toggle"
              aria-label={mobile ? "Đóng menu" : "Mở menu"}
              aria-controls="mobile-navigation"
              aria-expanded={mobile}
              onClick={() => {
                setMenu(false);
                setMobile(!mobile);
              }}
            >
              <Icon name={mobile ? "close" : "menu"} />
            </button>
            {user ? (
              <div className="user-navigation" ref={menuRef} onBlur={(event) => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenu(false);
              }}>
                <button
                  ref={trigger}
                  type="button"
                  className="user-trigger"
                  aria-label={`Tài khoản của ${user.displayName}`}
                  aria-expanded={menu}
                  aria-controls={menu ? "account-menu" : undefined}
                  onClick={() => {
                    setMobile(false);
                    setMenu(!menu);
                  }}
                >
                  {avatar}
                  <Icon name="chevron" size={13} className="account-chevron" />
                </button>
                {menu && (
                  <nav id="account-menu" className="account-dropdown" aria-label="Menu tài khoản">
                    <div className="account-dropdown-profile">
                      {avatar}
                      <div className="account-dropdown-identity">
                        <strong>{user.displayName}</strong>
                        <span className="dropdown-email">{user.email}</span>
                      </div>
                    </div>
                    <div className="account-dropdown-links">
                      <NavLink to="/tai-khoan" end onClick={() => {
                          if (location.pathname === "/tai-khoan") trigger.current?.focus();
                          setMenu(false);
                      }}>
                        <Icon name="user" size={16} />
                        Trang cá nhân
                      </NavLink>
                      {user.role.toLowerCase() === "admin" && (
                        <NavLink to="/quan-tri" onClick={() => {
                          if (location.pathname === "/quan-tri") trigger.current?.focus();
                          setMenu(false);
                        }}>
                          <Icon name="flag" size={16} />
                          Quản trị
                        </NavLink>
                      )}
                    </div>
                    <div className="account-dropdown-footer">
                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          setMenu(false);
                          notify("Bạn đã đăng xuất trên thiết bị này.");
                        }}
                      >
                        <Icon name="logOut" size={16} />
                        Đăng xuất
                      </button>
                    </div>
                  </nav>
                )}
              </div>
            ) : (
              <Link className="button login-cta button-small" to="/dang-nhap">
                <span>Đăng nhập</span>
              </Link>
            )}
            <Link className="button primary button-small" to="/dia-diem">
              <span>Viết đánh giá</span>
            </Link>
          </div>
        </div>
        {mobile && (
          <nav
            id="mobile-navigation"
            className="container mobile-nav"
            aria-label="Điều hướng trên điện thoại"
          >
            {links.map(([url, text]) => (
              <NavLink
                key={url}
                to={url}
                end={url === "/"}
                onClick={() => setMobile(false)}
              >
                {text}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="hp-wrap hp-footer">
          <div className="hp-footer-top">
            <div className="hp-footer-brand">
              <strong>FOODIE REVIEW</strong>
              <p>
                Cẩm nang ẩm thực sinh viên quanh ĐHQG TP.HCM. Không đặt món,
                không giao hàng.
              </p>
            </div>
            <div className="hp-footer-links">
              <nav className="hp-footer-col" aria-label="Thông tin website">
                <Link to="/thong-tin">Về chúng tôi</Link>
                <Link to="/thong-tin#bao-mat">Bảo mật</Link>
                <Link to="/thong-tin#dieu-khoan">Điều khoản</Link>
                <a href="/images/restaurant-illustrations/credits.html">Nguồn ảnh</a>
              </nav>
              <nav className="hp-footer-col" aria-label="Khám phá">
                <Link to="/dia-diem">Địa điểm</Link>
                <Link to="/cong-dong">Cộng đồng</Link>
                <Link to="/lien-he">Liên hệ</Link>
              </nav>
            </div>
          </div>
          <div className="hp-footer-bottom">
            <span>© {new Date().getFullYear()} FOODIE REVIEW</span>
            <span>Giá và giờ mở cửa là thông tin tham khảo.</span>
          </div>
        </div>
      </footer>
      <FoodAssistant />
    </>
  );
}
