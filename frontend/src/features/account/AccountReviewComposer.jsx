import { useId, useState } from "react";
import { useResource } from "../../shared/hooks/useResource";
import { placesApi } from "../places/placesApi";
import { ErrorState } from "../../shared/ui/States";
import { Select } from "../../shared/ui/Select";
import { ReviewForm } from "../reviews/ReviewForm";

async function loadReviewablePlaces(signal) {
  const places = await placesApi.allPlaces(signal);
  return places.filter((place) => !place.isDemo && place.status === 1)
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

export function AccountReviewComposer({ onSaved }) {
  const titleId = useId();
  const places = useResource(loadReviewablePlaces);
  const [placeId, setPlaceId] = useState();
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  function resetForm() {
    setPlaceId(undefined);
    setBusy(false);
    setDirty(false);
  }

  return (
    <section className="account-review-composer" aria-labelledby={titleId}>
      <h2 id={titleId}>Viết đánh giá quán</h2>
      {places.loading ? (
        <p role="status">Đang tải danh sách quán…</p>
      ) : places.error ? (
        <ErrorState error={places.error} onRetry={places.retry} />
      ) : places.data?.length ? (
        <>
          <div className="field">
            <span>Quán bạn muốn đánh giá</span>
            <Select
              label="Quán bạn muốn đánh giá"
              value={String(placeId ?? "")}
              disabled={busy}
              inline
              onChange={(value) => {
                const nextId = value ? Number(value) : undefined;
                if (nextId === placeId) return;
                if (dirty && !window.confirm("Đổi quán và bỏ đánh giá đang viết?"))
                  return;
                setDirty(false);
                setPlaceId(nextId);
              }}
            >
              <option value="">Chọn quán</option>
              {places.data.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.areaName ? `${place.name} · ${place.areaName}` : place.name}
                </option>
              ))}
            </Select>
          </div>
          {placeId !== undefined && (
            <ReviewForm
              key={placeId}
              placeId={placeId}
              onBusyChange={setBusy}
              onDirtyChange={setDirty}
              onCancel={resetForm}
              onSaved={() => {
                resetForm();
                onSaved();
              }}
            />
          )}
        </>
      ) : (
        <p>Chưa có quán nào nhận đánh giá.</p>
      )}
    </section>
  );
}
