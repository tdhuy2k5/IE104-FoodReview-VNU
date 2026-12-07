import { useCallback, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { positiveInt } from "../places/usePlaceFilters";
import { useResource } from "../../shared/hooks/useResource";
import { reportsApi } from "../reports/reportsApi";
import { dateLabel } from "../../shared/format";
import { Pagination } from "../../shared/ui/Pagination";
import { EmptyState, ErrorState } from "../../shared/ui/States";
import { reportReasons, reportStatuses } from "../reports/reportLabels";

export function MyReports({ userId }) {
  const [params, setParams] = useSearchParams();
  const page = Math.min(positiveInt(params.get("page")), 1_000_000);
  const reports = useResource(useCallback(
    (signal) => reportsApi.myReports(page, signal), [page, userId],
  ), true);
  const totalPages = reports.data?.totalPages;
  useEffect(() => {
    if (totalPages === undefined || page <= Math.max(1, totalPages)) return;
    setParams(totalPages > 1 ? { page: String(totalPages) } : {}, { replace: true });
  }, [totalPages, page, setParams]);

  return (
    <section aria-labelledby="my-reports-heading">
      <h2 className="account-section-title" id="my-reports-heading">Báo cáo của tôi</h2>
      {reports.loading && <p role="status">Đang tải báo cáo…</p>}
      {Boolean(reports.error) && <ErrorState error={reports.error} onRetry={reports.retry} />}
      {reports.data?.items.length ? (
        <div className="review-list">
          {reports.data.items.map((item) => (
            <article className="review-card report-card" key={`${item.kind}-${item.id}`}>
              <div className="report-card-heading">
                <h3>{reportReasons[item.reason] ?? "Lý do khác"}</h3>
                <span className="status-badge" data-report-status={item.status ?? "received"}>
                  {item.status === null ? "Đã tiếp nhận" : reportStatuses[item.status] ?? "Chưa rõ"}
                </span>
              </div>
              <p>
                {item.reviewRemoved ? "Đánh giá đã xóa" : item.kind === "automatic" ? "Đánh giá tự động" : "Đánh giá quán"}
                {item.placeName && <> · {item.placeSlug
                  ? <Link to={`/quan/${encodeURIComponent(item.placeSlug)}`}>{item.placeName}</Link>
                  : item.placeName}</>}
              </p>
              {item.description && <p className="report-description">{item.description}</p>}
              <div className="report-card-dates">
                <span>Đã gửi <time dateTime={item.createdAt}>{dateLabel(item.createdAt)}</time></span>
                {item.handledAt && <span>Xử lý ngày <time dateTime={item.handledAt}>{dateLabel(item.handledAt)}</time></span>}
              </div>
            </article>
          ))}
        </div>
      ) : !reports.loading && !reports.error && (
        <EmptyState title="Bạn chưa gửi báo cáo nào"
          description="Bạn có thể gửi báo cáo từ một đánh giá nếu cần quản trị viên xem xét.">
          <Link className="button secondary" to="/cong-dong">Xem đánh giá cộng đồng</Link>
        </EmptyState>
      )}
      <Pagination page={page} totalPages={totalPages ?? 0}
        onChange={(value) => setParams(value > 1 ? { page: String(value) } : {})} />
    </section>
  );
}
