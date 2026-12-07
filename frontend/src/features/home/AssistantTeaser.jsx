import { Icon } from "../../shared/ui/Icon";

export function AssistantTeaser() {
  const openAssistant = () =>
    window.dispatchEvent(new CustomEvent("open-assistant"));
  return (
    <section className="hp-assistant" aria-label="Trợ lý ẩm thực">
      <div className="hp-wrap hp-assistant-inner">
        <div>
          <span className="hp-eyebrow">Trợ lý ẩm thực</span>
          <h2>
            Đang đói mà chưa
            <br />
            biết ăn gì?
          </h2>
          <p>
            Hỏi theo món, khu vực hay mức giá. Trợ lý gợi ý quán quanh Làng kèm
            đánh giá cộng đồng và đường đi trên Google Maps.
          </p>
          <p className="example">
            Ví dụ: “Quán ngon, giá sinh viên ở KTX Khu B”
          </p>
          <button type="button" className="button" onClick={openAssistant}>
            Hỏi trợ lý ngay <Icon name="arrow" size={16} />
          </button>
        </div>
        <div className="hp-assistant-preview" aria-hidden="true">
          <div className="hp-ap-head">
            <Icon name="message" size={16} /> Trợ lý ẩm thực
          </div>
          <p className="hp-ap-q">Quán ngon, giá sinh viên ở KTX Khu B?</p>
          <p className="hp-ap-a">
            Mình gợi ý vài quán gần KTX B, giá dễ chịu và được đánh giá cao:
          </p>
          <div className="hp-ap-places">
            <div className="hp-ap-place">
              <strong>Bún Bò Huế O Oanh</strong>
              <span>★ 4.8</span>
            </div>
            <div className="hp-ap-place">
              <strong>Cơm Tấm Ngọc Thái</strong>
              <span>★ 4.7</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
