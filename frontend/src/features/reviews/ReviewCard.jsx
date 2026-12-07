import { useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../account/AuthContext";
import { useToast } from "../../shared/ui/ToastContext";
import { reviewsApi } from "./reviewsApi";
import { dateLabel, errorMessage } from "../../shared/format";
import { Modal } from "../../shared/ui/Modal";
import { Photo } from "../../shared/ui/Photo";
import { ReviewForm } from "./ReviewForm";
import { ReviewInteractions } from "./ReviewInteractions";
import { ReviewCardLayout } from "./ReviewCardLayout";
export function ReviewCard({
  review,
  onChanged,
  showStatus = false,
  reviewLinkFrom,
}) {
  const { user, refresh } = useAuth(),
    notify = useToast();
  const [mode, setMode] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const owned = !review.isSample && user?.id === review.author.id;
  const reviewAnchor = `danh-gia-${review.id}`;
  const placeLink = review.placeSlug && `/quan/${encodeURIComponent(review.placeSlug)}`;
  const reviewLink = reviewLinkFrom && placeLink ? `${placeLink}#${reviewAnchor}` : null;
  const reviewLinkState = reviewLink ? { from: reviewLinkFrom } : undefined;
  const close = () => {
    if (
      !busy &&
      (mode !== "edit" ||
        !dirty ||
        window.confirm("Đóng và bỏ các thay đổi chưa lưu?"))
    ) {
      setMode(null);
      setError("");
    }
  };
  return (
    <ReviewCardLayout
      id={reviewAnchor}
      name={review.author.displayName}
      rating={review.rating}
      content={reviewLink ? (
        <Link className="review-content-link" to={reviewLink} state={reviewLinkState}>{review.content}</Link>
      ) : review.content}
      meta={(
        <>
          {review.isSample ? <span className="status-badge">Đánh giá mẫu</span>
            : <time dateTime={review.createdAt}>{dateLabel(review.createdAt)}</time>}
          {" · "}
          {placeLink
            ? <Link to={reviewLink || placeLink} state={reviewLinkState}>{review.placeName}</Link>
            : review.placeName}
        </>
      )}
      status={showStatus && (
        <span className="status-badge">
          {["Chờ kiểm duyệt", "Đã đăng", "Đã ẩn"][review.status] || "Chưa rõ trạng thái"}
        </span>
      )}
    >
      {review.images.length > 0 && (
        <div className="review-images">
          {review.images.map((image) => (
            <Photo
              key={image.id}
              src={image.imageUrl}
              alt={image.altText || `Trải nghiệm tại ${review.placeName}`}
            />
          ))}
        </div>
      )}
      {review.status === 1 && <ReviewInteractions reviewId={review.id} authorId={review.author.id} showReplies={!review.isSample} />}
      {owned && (
        <div className="review-actions">
          <div className="review-owner-actions">
              <button className="text-button" onClick={() => setMode("edit")}>
                Chỉnh sửa
              </button>
              <button
                className="text-button danger"
                onClick={() => setMode("delete")}
              >
                Xóa
              </button>
          </div>
        </div>
      )}
      {mode === "edit" && (
        <Modal title="Chỉnh sửa đánh giá" busy={busy} onClose={close}>
          <ReviewForm
            placeId={review.placeId}
            initial={review}
            onBusyChange={setBusy}
            onDirtyChange={setDirty}
            onCancel={() => setMode(null)}
            onSaved={() => {
              setBusy(false);
              setMode(null);
              onChanged();
            }}
          />
        </Modal>
      )}
      {mode === "delete" && (
        <Modal title="Xóa đánh giá này?" onClose={close}>
          <p>
            Đánh giá và ảnh đính kèm sẽ không còn hiển thị. Thao tác này không
            thể hoàn tác.
          </p>
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
          <div className="form-actions">
            <button
              className="button secondary"
              disabled={busy}
              onClick={close}
            >
              Giữ lại
            </button>
            <button
              className="button danger-button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await reviewsApi.deleteReview(review.id);
                  notify("Đã xóa đánh giá.");
                  setMode(null);
                  onChanged();
                  void refresh().catch(() => {});
                } catch (err) {
                  setError(errorMessage(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Đang xóa…" : "Xóa đánh giá"}
            </button>
          </div>
        </Modal>
      )}
    </ReviewCardLayout>
  );
}
