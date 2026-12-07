# Food Review — Làng Đại học

> Đồ án môn IE104 — Internet và Công nghệ Web, Trường Đại học Công nghệ Thông tin, ĐHQG-HCM.

Nền tảng khám phá và đánh giá quán ăn quanh Làng Đại học. Người dùng có thể lọc quán theo khu vực, loại món và khoảng giá; xem thông tin, đánh giá và chỉ đường; trợ lý AI hỗ trợ tìm quán bằng câu hỏi tự nhiên dựa trên dữ liệu của dự án.

## Công nghệ và kiến trúc

- **Frontend:** HTML, CSS, JavaScript và React 19. Vite biên dịch JSX và đóng gói giao diện gọi REST API qua `/api`.
- **Backend:** ASP.NET Core 9 Web API, Dapper, JWT; Swagger tại `/swagger` khi chạy môi trường Development.
- **Database:** PostgreSQL 16 với pgvector; schema nguồn ở `docs/schema.sql`, được áp dụng khi API khởi động.
- **AI/RAG:** Gemini API tạo embedding và câu trả lời; tìm kiếm vector quán/review trong PostgreSQL rồi đưa ngữ cảnh truy xuất vào câu trả lời.
- **Bản đồ:** lưu `Latitude` và `Longitude` trên bản ghi quán; backend tính khoảng cách Haversine khi có vị trí người dùng và tạo Google Maps directions URL. Website có thể bật bản đồ nhúng tùy chọn bằng Maps Embed API key.
- **Triển khai phát triển:** Docker Compose chạy PostgreSQL và API; Vite chạy frontend độc lập.

Luồng chatbot: câu hỏi (và tùy chọn tọa độ do người dùng chủ động chia sẻ) → embedding Gemini → truy xuất pgvector và review công khai → Gemini sinh câu trả lời theo ngữ cảnh → giao diện hiển thị gợi ý quán, giá, điểm, review nổi bật, khoảng cách và link chỉ đường. Nếu chưa có Gemini API key, API chuyển sang tìm kiếm từ khóa cơ bản; tính năng tìm đường bằng link vẫn hoạt động từ tọa độ đã lưu.

## Bố cục repository

```text
frontend/src/app/         Định tuyến và bố cục chung
frontend/src/pages/       Các trang ghép giao diện theo URL
frontend/src/features/    Giao diện, API client và kiểu dữ liệu theo tính năng
frontend/src/shared/      HTTP client, hook và thành phần dùng chung
backend/FoodReview.Api/   API ASP.NET Core, dịch vụ, DTO và dữ liệu seed
data/source/              Tệp thu thập dùng để đối chiếu nguồn
docs/schema.sql           Schema PostgreSQL và các nâng cấp hiện có
docker-compose.yml        PostgreSQL và API
```

Xem [cây thư mục đầy đủ và cách tìm file](docs/PROJECT-STRUCTURE.md). Dữ liệu thu thập nằm ở [data/source/restaurants.json](data/source/restaurants.json). API đọc danh mục seed từ [Data/catalog.json](backend/FoodReview.Api/Data/catalog.json).

## Chạy dự án

### 1. API và PostgreSQL

Cần Docker Desktop đang chạy. Mở PowerShell trong bản clone có file `backend/FoodReview.Api/Data/catalog.json`. Để chạy API, PostgreSQL và tự nạp danh sách quán, dùng lệnh sau từ thư mục gốc.

```powershell
docker compose up --build -d
```

- API/Swagger: `http://127.0.0.1:5057/swagger`
- PostgreSQL: `127.0.0.1:55477` (database `foodreview`)

Gemini là tùy chọn. Backend dùng tìm kiếm từ khóa khi chưa có key. Google yêu cầu người sử dụng Gemini API đủ 18 tuổi và giới hạn tích hợp trong ứng dụng hướng đến hoặc có khả năng được người dưới 18 tuổi sử dụng. Xem [điều khoản Gemini API](https://ai.google.dev/gemini-api/terms).

Với môi trường đáp ứng điều khoản của Google, người quản lý triển khai có thể sao chép `.env.example` thành `.env` ở thư mục gốc và cấu hình `GEMINI_API_KEY` tại đó, rồi chạy `docker compose up -d --force-recreate api` để API đọc cấu hình mới. Giữ khóa ở backend và ngoài Git.

### 2. Frontend React

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Mở địa chỉ Vite in trong terminal. Vite ưu tiên cổng 5173 rồi tự chọn cổng kế tiếp nếu 5173 đang bận. Vite mặc định gọi API Docker tại `http://127.0.0.1:5057`. Nếu `frontend/.env.local` đã có `API_PROXY_TARGET` từ trước, cập nhật nó thành địa chỉ này. Với backend chạy bằng `dotnet run`, đặt `API_PROXY_TARGET=http://127.0.0.1:5114`. Khởi động lại Vite sau khi đổi địa chỉ.

### Kiểm tra danh sách quán

Tại thư mục gốc, chạy `docker compose ps`, rồi kiểm tra số quán bằng PowerShell.

```powershell
(Invoke-RestMethod 'http://127.0.0.1:5057/api/places').data.totalCount
```

Danh mục cài đặt mới có 52 thẻ, gồm 50 hồ sơ có nguồn địa điểm và 2 quán mẫu. Khi API hiện dữ liệu cũ, dùng `docker compose up -d --build api` trong đúng bản clone. API đọc `catalog.json` đã đóng gói trong image và tự nhập những quán còn thiếu theo slug. Giữ volume PostgreSQL để giữ quán, tài khoản, lời nhắn và đánh giá đã lưu.

Khi API khởi động với Gemini key, backend tự đồng bộ embedding cho quán và đánh giá có trong database. Nếu chưa có key, API vẫn chạy với tìm kiếm từ khóa dự phòng; link Google Maps không cần Gemini key. Không đặt Gemini key trong `frontend/.env.local` hoặc bất kỳ biến `VITE_*` nào.

### Kiểm tra tự động và triển khai

GitHub Actions build backend, kiểm thử và build frontend khi có pull request vào `main`. Khi có cập nhật trên `main`, workflow build image backend lên GHCR và có thể triển khai API cùng PostgreSQL lên EC2 nếu đã cấu hình máy chủ. `docker-compose.prod.yml` lấy `POSTGRES_PASSWORD` và `JWT_KEY` từ tệp `.env` trên máy chủ. Các tài khoản thử có mật khẩu cố định chỉ được tạo khi chạy ở môi trường Development.

### Bản đồ nhúng

Trang chi tiết luôn nhúng OpenStreetMap khi hồ sơ có tọa độ, không cần API key. Nếu muốn nhúng Google Maps, bật **Maps Embed API**, tạo key riêng, giới hạn key cho Maps Embed API và website/referrer của frontend, rồi đặt `VITE_GOOGLE_MAPS_EMBED_API_KEY` trong cấu hình build/deploy frontend. Đây là key công khai phía trình duyệt nên phải áp dụng giới hạn; không dùng Gemini key ở frontend. Link chỉ đường Google Maps luôn khả dụng khi quán có tọa độ.

## Dữ liệu và RAG

Trang Cộng đồng lấy các đánh giá công khai từ `GET /api/reviews/community`. Trang Liên hệ lưu góp ý vào PostgreSQL. Khi quản trị viên đăng nhập, hộp thư góp ý xuất hiện ngay trên trang Liên hệ.

Backend tự nạp [danh mục quán](backend/FoodReview.Api/Data/catalog.json) khi khởi động. Danh mục gồm 50 hồ sơ quán có nguồn công khai và hai hồ sơ minh họa được gắn nhãn **Quán mẫu**. Quá trình nạp đối chiếu slug và ẩn các hồ sơ hư cấu cũ nằm ngoài danh mục mẫu.

Mỗi quán có thẻ chi tiết và thực đơn tham khảo. Quán có nguồn công khai hiển thị liên kết để đối chiếu giá, giờ và địa chỉ.

- `Places.Latitude` / `Places.Longitude` là tọa độ quán, không phải trường URL Google Maps. Link được tạo từ tọa độ khi trả DTO.
- `PlaceEmbeddings` và `ReviewEmbeddings` lưu nội dung truy xuất, vector 768 chiều, model embedding và thời điểm đồng bộ.
- Khi thay model embedding, tiến trình đồng bộ sẽ nhận diện model cũ và tạo lại vector.
- Dữ liệu mẫu được nạp khi bảng tài khoản, khu vực hoặc danh mục tương ứng chưa có dữ liệu.
- Form khảo sát đánh giá quán là kênh thu thập dữ liệu ngoài website; dữ liệu chỉ xuất hiện trong chatbot sau khi được đưa vào database và đồng bộ embedding.

## Tài liệu liên quan

- [Frontend React README](frontend/README.md)
- [Kiến trúc hệ thống](docs/ARCHITECTURE-SPINE.md)
- [Yêu cầu sản phẩm](docs/prd.md)
- [Hướng dẫn thu thập dữ liệu](docs/DATA_COLLECTION_GUIDE.md)
- [Schema PostgreSQL](docs/schema.sql)
