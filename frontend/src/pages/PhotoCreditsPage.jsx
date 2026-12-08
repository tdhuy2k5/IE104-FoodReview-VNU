import { Icon } from "../shared/ui/Icon";
import { dishPhotos, venuePhotos } from "./photoCredits";
import "./PhotoCreditsPage.css";

function CreditSection({ id, title, description, photos }) {
  return (
    <section id={id} className="photo-credits-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <p>{description}</p>
      <ul className="photo-credits-grid">
        {photos.map(({ name, image, author, version, source, license, licenseUrl }) => (
          <li className="photo-credit" key={source}>
            <img src={image} alt="" width="320" height="200" loading="lazy" />
            <div className="photo-credit-body">
              <h3>{name}</h3>
              <p>{author}{version && <> · {version}</>}</p>
              <div className="photo-credit-links">
                <a href={source} className="text-button" aria-label={`Xem ảnh nguồn của ${name}`}>
                  Xem nguồn <Icon name="arrow" size={15} />
                </a>
                <a href={licenseUrl} className="photo-credit-license">{license}</a>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function PhotoCreditsPage() {
  return (
    <div className="container page-space photo-credits">
      <header className="photo-credits-heading">
        <h1>Nguồn ảnh</h1>
        <p>Xem ảnh gốc, tên tác giả và giấy phép của các hình ảnh được ghi nguồn trên Foodie Review.</p>
        <nav aria-label="Nhóm nguồn ảnh">
          <a href="#anh-mon-an">Ảnh món ăn</a>
          <a href="#anh-dia-diem">Ảnh địa điểm</a>
        </nav>
      </header>
      <CreditSection id="anh-mon-an" title="Ảnh món ăn" photos={dishPhotos}
        description="Ảnh minh họa món ăn từ Wikimedia Commons. Trang nguồn ghi thêm thông tin về ảnh và nơi chụp." />
      <CreditSection id="anh-dia-diem" title="Ảnh địa điểm" photos={venuePhotos}
        description="Ảnh địa điểm do Thổ địa Dĩ An công bố. Website sử dụng bản thu nhỏ WebP." />
    </div>
  );
}
