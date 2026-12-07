import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../account/AuthContext";
import { useToast } from "../../shared/ui/ToastContext";
import { useResource } from "../../shared/hooks/useResource";
import { reviewsApi } from "./reviewsApi";
import { reportsApi } from "../reports/reportsApi";
import { errorMessage } from "../../shared/format";
import { Icon } from "../../shared/ui/Icon";
import { Modal } from "../../shared/ui/Modal";
import { Select } from "../../shared/ui/Select";
import { ReviewReplies } from "./ReviewReplies";
import { reportReasons } from "../reports/reportLabels";
import "./ReviewInteractions.css";

const reactions = [
  { id: "like", emoji: "👍", label: "Thích" },
  { id: "love", emoji: "❤️", label: "Yêu thích" },
  { id: "laugh", emoji: "😂", label: "Haha" },
  { id: "wow", emoji: "😮", label: "Wow" },
  { id: "sad", emoji: "😢", label: "Buồn" },
  { id: "angry", emoji: "😠", label: "Phẫn nộ" },
];

export const reactionChanged = "foodreview:reaction-changed";

export function ReviewInteractions(target) {
  const { reviewId, authorId, showReplies } = target;
  const { user } = useAuth();
  const location = useLocation();
  const notify = useToast();
  const login = `/dang-nhap?next=${encodeURIComponent(location.pathname + location.search + location.hash)}`;
  const resource = useResource(useCallback(
    (signal) => reviewsApi.reviewReactions(reviewId, signal),
    [reviewId, user?.id],
  ), true);
  const { retry } = resource;
  const footer = useRef(null);
  const trigger = useRef(null);
  const options = useRef(null);
  const picker = useRef(null);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("0");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [repliesOpen, setRepliesOpen] = useState(false);
  const repliesId = useId();

  useEffect(() => {
    function sync(event) {
      if ((event).detail === reviewId) retry();
    }
    window.addEventListener(reactionChanged, sync);
    window.addEventListener("focus", retry);
    const timer = window.setInterval(() => {
      const rect = footer.current?.getBoundingClientRect();
      if (!document.hidden && rect && rect.bottom > 0 && rect.top < window.innerHeight) retry();
    }, 25_000);
    return () => {
      window.removeEventListener(reactionChanged, sync);
      window.removeEventListener("focus", retry);
      window.clearInterval(timer);
    };
  }, [reviewId, retry]);

  useEffect(() => {
    if (!open) return;
    const panel = options.current;
    (panel?.querySelector('button[aria-pressed="true"]') ??
      panel?.querySelector("button"))?.focus();
    function closeOutside(event) {
      if (!picker.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  const mine = reactions.find(({ id }) => id === resource.data?.mine);
  const counts = reactions
    .map((reaction) => ({ ...reaction, count: resource.data?.counts?.[reaction.id] ?? 0 }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count);
  const total = counts.reduce((sum, { count }) => sum + count, 0);

  async function choose(reaction) {
    if (!user || saving) return;
    setSaving(true);
    setOpen(false);
    trigger.current?.focus();
    try {
      await reviewsApi.setReviewReaction(reviewId, mine?.id === reaction ? null : reaction);
      window.dispatchEvent(new CustomEvent(reactionChanged, { detail: reviewId }));
    } catch (err) {
      notify(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="review-interactions" ref={footer}>
      {total > 0 && (
        <div className="review-reaction-summary" role="status">
          <span className="review-reaction-stack" aria-hidden="true">
            {counts.slice(0, 3).map(({ id, emoji }) => <span key={id}>{emoji}</span>)}
          </span>
          <span title={counts.map(({ label, count }) => `${label}: ${count}`).join(" · ")}>
            <span aria-hidden="true">{total}</span>
            <span className="sr-only">
              {`${total} cảm xúc. ${counts.map(({ label, count }) => `${label} ${count}`).join(", ")}.`}
            </span>
          </span>
        </div>
      )}
      <div className="review-reaction-buttons">
        {user ? (
          <div className="review-reaction-picker" ref={picker}
            onKeyDown={(event) => {
              if (event.key === "Escape" && open) {
                event.preventDefault();
                event.stopPropagation();
                setOpen(false);
                trigger.current?.focus();
              }
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
            }}
          >
            <button ref={trigger} type="button" className="review-reaction"
              aria-expanded={open} aria-controls={open ? panelId : undefined}
              aria-disabled={saving || resource.loading}
              data-selected={Boolean(mine)}
              onClick={() => {
                if (!saving && !resource.loading) {
                  if (resource.error) retry();
                  setOpen((value) => !value);
                }
              }}
            >
              {mine ? <span aria-hidden="true">{mine.emoji}</span> : <Icon name="thumbUp" size={17} />}
              {mine?.label ?? "Thả cảm xúc"}
            </button>
            {open && (
              <div ref={options} id={panelId} className="review-reaction-options" role="group" aria-label="Chọn cảm xúc">
                {reactions.map(({ id, emoji, label }) => (
                  <button key={id} type="button" className="review-reaction-option"
                    aria-pressed={mine?.id === id} aria-label={label} title={label}
                    onClick={() => choose(id)}
                  >
                    <span aria-hidden="true">{emoji}</span>
                    <small>{label}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <Link className="review-reaction" aria-label="Đăng nhập để thả cảm xúc" to={login}>
            <Icon name="thumbUp" size={17} />Thả cảm xúc
          </Link>
        )}
        {showReplies && (
          <button type="button" className="review-reaction"
            aria-expanded={repliesOpen} aria-controls={repliesId}
            onClick={() => setRepliesOpen((current) => !current)}>
            <Icon name="message" size={16} />{repliesOpen ? "Ẩn phản hồi" : "Trả lời"}
          </button>
        )}
        {(!user || user.id !== authorId) && (user ? (
          <button type="button" className="review-report" onClick={() => { setError(""); setReporting(true); }}>
            <Icon name="flag" size={15} />Báo cáo
          </button>
        ) : (
          <Link className="review-report" aria-label="Đăng nhập để báo cáo" to={login}>
            <Icon name="flag" size={15} />Báo cáo
          </Link>
        ))}
      </div>
      {showReplies && (
        <ReviewReplies key={reviewId} open={repliesOpen} target={reviewId} id={repliesId} login={login} />
      )}
      {reporting && (
        <Modal title="Báo cáo đánh giá" busy={busy} onClose={() => { if (!busy) setReporting(false); }}>
          <form onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              await reportsApi.report(reviewId, Number(reason), description.trim());
              notify("Đã gửi báo cáo đến quản trị viên.");
              setReporting(false);
              setReason("0");
              setDescription("");
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}>
            <p className="form-description">Giúp cộng đồng giữ thông tin hữu ích và tôn trọng nhau.</p>
            <div className="field">Lý do
              <Select label="Lý do báo cáo" value={reason} disabled={busy} onChange={setReason}>
                {reportReasons.map((label, index) => <option key={label} value={String(index)}>{label}</option>)}
              </Select>
            </div>
            <label className="field">Mô tả thêm (không bắt buộc)
              <textarea maxLength={500} rows={3} disabled={busy} value={description} onChange={(event) => setDescription(event.target.value)} />
            </label>
            {error && <p className="field-error" role="alert">{error}</p>}
            <div className="form-actions">
              <button type="button" className="button secondary" disabled={busy} onClick={() => setReporting(false)}>Hủy</button>
              <button className="button primary" disabled={busy}>{busy ? "Đang gửi…" : "Gửi báo cáo"}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
