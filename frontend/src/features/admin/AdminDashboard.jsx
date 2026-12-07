import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Modal } from "../../shared/ui/Modal";
import { Pagination } from "../../shared/ui/Pagination";
import { ErrorState } from "../../shared/ui/States";
import { reportReasons, reportStatuses } from "../reports/reportLabels";
import { useToast } from "../../shared/ui/ToastContext";
import { useResource } from "../../shared/hooks/useResource";
import { adminApi } from "./adminApi";
import { dateLabel, errorMessage } from "../../shared/format";
import "./AdminDashboard.css";

const tabs = [
  ["bao-cao", "Báo cáo"],
  ["danh-gia", "Đánh giá"],
  ["tai-khoan", "Tài khoản"],
  ["dia-diem", "Địa điểm"],
];
const reviewStatuses = ["Chờ duyệt", "Đã đăng", "Đã ẩn"];
const placeStatuses = ["Bản nháp", "Đã đăng", "Đã ẩn"];

function DataList({ children, empty, loading, error, retry }) {
  return (
    <>
      {loading && <p role="status">Đang tải dữ liệu…</p>}
      {Boolean(error) && <ErrorState error={error} onRetry={retry} />}
      {children || (!loading && !error && <p className="admin-empty">{empty}</p>)}
    </>
  );
}

function Status({ value, labels }) {
  return <span className="status-badge" data-report-status={value}>{labels[value] ?? "Chưa rõ"}</span>;
}

function Reports({ ask }) {
  const reports = useResource(adminApi.adminReports, true);
  const [pendingOnly, setPendingOnly] = useState(true);
  const items = (reports.data ?? []).filter((item) => !pendingOnly || item.status === 0);
  return (
    <>
      <div className="admin-list-heading">
        <h2>Báo cáo vi phạm</h2>
        <label><input type="checkbox" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} /> Chỉ hiện báo cáo đang chờ</label>
      </div>
      <DataList {...reports} empty={pendingOnly ? "Không còn báo cáo đang chờ." : "Chưa có báo cáo."}>
        {!!items.length && <div className="review-list">
          {items.map((item) => {
            function resolve(status, hide = false) {
              ask({
                title: hide ? "Xử lý và ẩn đánh giá?" : status === 1 ? "Đánh dấu đã xử lý?" : "Bỏ qua báo cáo?",
                description: hide ? "Đánh giá này sẽ được ẩn khỏi các trang công khai." : "Người gửi sẽ thấy trạng thái cập nhật trong Trang cá nhân.",
                run: async () => { await adminApi.resolveReport(item.kind, item.id, status, hide); reports.retry(); },
              });
            }
            return (
              <article className="review-card report-card" key={`${item.kind}-${item.id}`}>
                <div className="report-card-heading">
                  <h3>{reportReasons[item.reason] ?? "Lý do khác"}</h3>
                  <Status value={item.status} labels={reportStatuses} />
                </div>
                <p>{item.reporterName} · <time dateTime={item.createdAt}>{dateLabel(item.createdAt)}</time></p>
                {item.kind === "automatic" ? (
                  <p>Đánh giá tự động · {item.placeName} {item.target && <small>({item.target})</small>}</p>
                ) : (
                  <p>{item.reviewId ? `Đánh giá #${item.reviewId} · ${item.reviewAuthorName}` : "Đánh giá đã xóa"}</p>
                )}
                {item.reviewContent && <blockquote>{item.reviewContent}</blockquote>}
                {item.description && <p className="report-description">{item.description}</p>}
                {item.status === 0 && <div className="admin-actions">
                  <button className="button secondary button-small" onClick={() => resolve(2)}>Bỏ qua</button>
                  <button className="button secondary button-small" onClick={() => resolve(1)}>Đánh dấu đã xử lý</button>
                  {item.kind === "review" && !!item.reviewId && (
                    <button className="button primary button-small" onClick={() => resolve(1, true)}>Xử lý và ẩn đánh giá</button>
                  )}
                </div>}
              </article>
            );
          })}
        </div>}
      </DataList>
    </>
  );
}

function Reviews({ ask }) {
  const [page, setPage] = useState(1);
  const reviews = useResource(useCallback((signal) => adminApi.adminReviews(page, signal), [page]), true);
  return (
    <>
      <h2>Kiểm duyệt đánh giá</h2>
      <DataList {...reviews} empty="Chưa có đánh giá.">
        {!!reviews.data?.items.length && <div className="review-list">
          {reviews.data.items.map((item) => (
            <article className="review-card report-card" key={item.id}>
              <div className="report-card-heading">
                <h3>{item.authorName} · {item.rating}/5</h3>
                <Status value={item.status} labels={reviewStatuses} />
              </div>
              <p>{item.placeName} · <time dateTime={item.createdAt}>{dateLabel(item.createdAt)}</time></p>
              <p className="report-description">{item.content}</p>
              <div className="admin-actions">
                <button className="button secondary button-small" onClick={() => {
                  const status = item.status === 1 ? 2 : 1;
                  ask({
                    title: status === 2 ? "Ẩn đánh giá?" : "Công khai đánh giá?",
                    description: `Đánh giá của ${item.authorName} tại ${item.placeName}.`,
                    run: async () => { await adminApi.setAdminReviewStatus(item.id, status); reviews.retry(); },
                  });
                }}>{item.status === 1 ? "Ẩn đánh giá" : "Công khai đánh giá"}</button>
              </div>
            </article>
          ))}
        </div>}
      </DataList>
      <Pagination page={page} totalPages={reviews.data?.totalPages ?? 0} onChange={setPage} />
    </>
  );
}

function Users({ ask }) {
  const users = useResource(adminApi.adminUsers, true);
  return (
    <>
      <h2>Quản lý tài khoản</h2>
      <DataList {...users} empty="Chưa có tài khoản.">
        {!!users.data?.length && <ul className="admin-rows">
          {users.data.map((item) => (
            <li key={item.id}>
              <div><strong>{item.displayName}</strong><p>{item.email}</p></div>
              <span>{item.role.toLowerCase() === "admin" ? "Admin" : item.status === 1 ? "Đã khóa" : "Hoạt động"}</span>
              {item.role.toLowerCase() !== "admin" && (
                <button className="button secondary button-small" onClick={() => {
                  const status = item.status === 1 ? 0 : 1;
                  ask({
                    title: status === 1 ? "Khóa tài khoản?" : "Mở khóa tài khoản?",
                    description: item.email,
                    run: async () => { await adminApi.setAdminUserStatus(item.id, status); users.retry(); },
                  });
                }}>{item.status === 1 ? "Mở khóa" : "Khóa tài khoản"}</button>
              )}
            </li>
          ))}
        </ul>}
      </DataList>
    </>
  );
}

function Places({ ask }) {
  const places = useResource(adminApi.adminPlaces, true);
  return (
    <>
      <h2>Quản lý địa điểm</h2>
      <DataList {...places} empty="Chưa có địa điểm.">
        {!!places.data?.length && <ul className="admin-rows">
          {places.data.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.status === 1 ? <Link to={`/quan/${encodeURIComponent(item.slug)}`}>{item.name}</Link> : item.name}</strong>
                <p>{item.areaName}{item.isDemo ? " · Hồ sơ minh họa" : ""}</p>
              </div>
              <Status value={item.status} labels={placeStatuses} />
              <button className="button secondary button-small" onClick={() => {
                const status = item.status === 1 ? 2 : 1;
                ask({
                  title: status === 2 ? "Ẩn địa điểm?" : "Công khai địa điểm?",
                  description: item.name,
                  run: async () => { await adminApi.setAdminPlaceStatus(item.id, status); places.retry(); },
                });
              }}>{item.status === 1 ? "Ẩn địa điểm" : "Công khai"}</button>
            </li>
          ))}
        </ul>}
      </DataList>
    </>
  );
}

export function AdminDashboard() {
  const [params] = useSearchParams();
  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const notify = useToast();

  const active = tabs.find(([id]) => id === params.get("muc"))?.[0] ?? "bao-cao";
  function ask(next) { setError(""); setAction(next); }
  return (
    <div className="container page-space admin-page">
      <header className="page-heading admin-heading">
        <h1>Quản trị</h1>
        <Link className="button secondary button-small" to="/lien-he#contact-inbox-title">Hộp thư góp ý</Link>
      </header>
      <nav className="account-tabs admin-tabs" aria-label="Các mục quản trị">
        {tabs.map(([id, label]) => (
          <Link key={id} to={id === "bao-cao" ? "/quan-tri" : `?muc=${id}`}
            className={active === id ? "active" : undefined}
            aria-current={active === id ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
      <section className="admin-content">
        {active === "bao-cao" && <Reports ask={ask} />}
        {active === "danh-gia" && <Reviews ask={ask} />}
        {active === "tai-khoan" && <Users ask={ask} />}
        {active === "dia-diem" && <Places ask={ask} />}
      </section>
      {action && <Modal title={action.title} busy={busy} onClose={() => setAction(null)}>
        <p>{action.description}</p>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button className="button secondary" disabled={busy} onClick={() => setAction(null)}>Hủy</button>
          <button className="button primary" disabled={busy} onClick={async () => {
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              await action.run();
              setAction(null);
              notify("Đã lưu thay đổi.");
            } catch (err) { setError(errorMessage(err)); }
            finally { setBusy(false); }
          }}>{busy ? "Đang lưu…" : "Xác nhận"}</button>
        </div>
      </Modal>}
    </div>
  );
}
