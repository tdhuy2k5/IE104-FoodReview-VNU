import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../features/account/AuthContext";
import { AdminDashboard } from "../features/admin/AdminDashboard";
import { EmptyState } from "../shared/ui/States";

export function AdminPage() {
  const { user, restoring } = useAuth();
  const location = useLocation();
  if (restoring) return <div className="container page-space loading-text" role="status">Đang khôi phục phiên đăng nhập…</div>;
  if (!user) return <Navigate replace to={`/dang-nhap?next=${encodeURIComponent(location.pathname + location.search)}`} />;
  if (user.role.toLowerCase() !== "admin") return (
    <div className="container page-space">
      <EmptyState title="Trang dành cho quản trị viên" description="Bạn có thể quay về Trang cá nhân để quản lý tài khoản của mình.">
        <Link className="button primary" to="/tai-khoan">Trang cá nhân</Link>
      </EmptyState>
    </div>
  );

  return <AdminDashboard />;
}
