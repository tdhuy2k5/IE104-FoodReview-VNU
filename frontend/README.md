# Foodie Review · React frontend

Frontend dùng HTML, CSS và JavaScript với React. `index.html` chứa khung trang, `src/main.jsx` khởi động React. Các file `.jsx` dựng giao diện, file `.js` xử lý logic và gọi API, còn các file `.css` quy định cách hiển thị. Vite đóng gói giao diện và chuyển các yêu cầu `/api` đến backend khi phát triển.

## Chạy tại máy

```powershell
cd frontend
npm.cmd ci --cache .npm-cache
npm.cmd run dev
```

Mở địa chỉ Vite in trong terminal, mặc định `http://127.0.0.1:5173`.

Vite mặc định chuyển `/api` đến Docker tại `http://127.0.0.1:5057`. Khi chạy backend bằng `dotnet run`, đặt `API_PROXY_TARGET=http://127.0.0.1:5114` trong `.env.local` rồi khởi động lại Vite. Xem [hướng dẫn chạy toàn dự án](../README.md#chạy-dự-án).

Frontend hiển thị lỗi kết nối cùng nút thử lại khi API chưa sẵn sàng; không chuyển sang dữ liệu quán giả. Ảnh tô bún chibi trên trang chủ minh họa chủ đề ẩm thực.

## Phạm vi đã triển khai

- Trang chủ và trang địa điểm: nút Bộ lọc nằm ở đầu danh sách. Bộ lọc khu vực, danh mục món, tiêu chí quán và mức giá kết hợp với phân trang từ server. Gợi ý món trên trang chủ dùng chung truy vấn từ khóa và ghi vào URL.
- Chi tiết quán theo slug: dữ liệu thật, menu, khoảng giá, địa chỉ, giờ mở cửa, link chỉ đường từ tọa độ; bản đồ nhúng là tùy chọn và cần Maps Embed API key.
- Trợ lý ẩm thực ở mọi trang: gửi câu hỏi đến `POST /api/chat`, hiển thị trả lời và các quán được truy xuất, review nổi bật, khoảng giá/điểm/khoảng cách cùng link Google Maps. Chia sẻ vị trí chỉ xảy ra sau khi người dùng bấm nút và chấp thuận quyền trình duyệt.
- Đăng ký, đăng nhập, hồ sơ, thay avatar, đăng xuất; token chỉ giữ trong bộ nhớ của tab. Tải lại trang cần đăng nhập lại. Không có refresh token hoặc API thu hồi token ở Backend hiện tại.
- Lưu/bỏ lưu quán được đồng bộ giữa các trang, khóa request trùng và xử lý lỗi. Không tự retry API toggle.
- Review: chọn điểm nguyên 1–5, nội dung tối đa 2.000 ký tự, tối đa 5 ảnh theo giới hạn UI. Upload từng ảnh JPG/PNG/WebP ≤5 MB rồi gửi URL. Sửa/xóa review chính chủ, báo cáo review với lý do.
- Loading, empty, error, 404, phản hồi thành công, modal native có quản lý focus, liên kết skip-to-content, các form có label.
- Route: `/`, `/dia-diem`, `/quan/:slug`, `/cong-dong`, `/lien-he`, `/dang-nhap`, `/dang-ky`, `/tai-khoan`, `/tai-khoan/quan-da-luu`, `/tai-khoan/danh-gia`, `/tai-khoan/bao-cao`, `/thong-tin`.

## Hiệu ứng 3D

Không dùng Three.js/GSAP hoặc thư viện animation. Hook `useTilt` hỗ trợ hiệu ứng với con trỏ chính xác ở các thành phần có bật hiệu ứng. Hình tô bún có hoạt ảnh ngắn khi mở trang. Chỉ đo bố cục khi pointer đi vào, cập nhật bằng `requestAnimationFrame`, hủy frame khi rời/unmount. Ảnh hero, nhãn và nội dung thẻ có lớp `translateZ` cùng bóng tạo chiều sâu. Mobile giữ chiều sâu thị giác bằng lớp ảnh/bóng và phản hồi nút; không nghiêng theo thao tác chạm để tránh cản cuộn trang. `prefers-reduced-motion` tắt các chuyển động không thiết yếu và giữ nội dung hiển thị.

## Hợp đồng API

Nhóm Tiêu chí quán lọc kết quả trước khi phân trang. “Có đánh giá cộng đồng” dựa trên các bài đánh giá do người dùng đăng. Thẻ quán và trang chi tiết hiển thị tổng số bài đánh giá do người dùng đăng. “Từ 4 sao” gửi `MinRating` và dùng điểm trung bình từ bài do người dùng đăng đã xuất bản. Hai hướng giá chỉ lấy quán có giá và “Quán mới đăng” lấy quán được thêm vào web trong 30 ngày qua. `SortOrders` sắp thứ tự các kết quả đã đáp ứng tiêu chí.

Mỗi nhóm trong `src/features/` chứa các hàm gọi API và ghi chú JSDoc mô tả dữ liệu trả về. `src/shared/api/http.js` xử lý yêu cầu HTTP, token và lỗi dùng chung. Hãy đối chiếu endpoint với controller thực tế.

| Nhóm | API |
|---|---|
| Danh mục/khu vực | `GET /api/categories`, `GET /api/areas` |
| Quán | `GET /api/places`, `GET /api/places/slug/{slug}` |
| Tài khoản | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile` |
| Lưu quán | `GET /api/favorites`, `POST /api/places/{id}/favorite` |
| Review | `GET/POST /api/reviews/place/{placeId}`, `GET /api/reviews/my`, `PUT/DELETE /api/reviews/{id}` |
| Báo cáo | `POST /api/reviews/{id}/report` |
| Upload | `POST /api/upload?folder=images`, multipart field `file` |
| Tìm kiếm AI / chatbot | `POST /api/chat`, `GET /api/chat/search`; đồng bộ vector: `POST /api/chat/sync` (Admin) |

Danh sách quán sử dụng `Search`, `AreaIds`, `CategoryIds`, `MinPrice`, `MaxPrice`, `SortOrders`, `PageIndex`, `PageSize`. Các nhóm chọn nhiều truyền tham số lặp, ví dụ `AreaIds=1&AreaIds=2`. Thứ tự `SortOrders` là thứ tự ưu tiên. API vẫn nhận `AreaId`, `CategoryId` và `SortBy` cho client cũ. Review dùng `page`, `pageSize`. Response bọc bởi `success/message/data`; enum được ánh xạ theo số. HTTP client xử lý cả ProblemDetails và lỗi proxy không phải JSON. URL ảnh `/uploads/...` được phân giải theo origin API. `VITE_` là biến công khai trong bundle; không đặt khóa bí mật tại đây.

### Gemini và Google Maps

- Gemini API key chỉ cấu hình ở Backend qua `Gemini__ApiKey` hoặc `GEMINI_API_KEY` trong Docker Compose. Khi key có mặt, API đồng bộ các embedding còn thiếu hoặc thuộc model cũ lúc khởi động; không có MCP server trong repository hiện tại.
- Nếu chưa có Gemini key, chatbot vẫn có thể trả kết quả từ fallback tìm kiếm từ khóa, nhưng không sinh câu trả lời Gemini hoặc dùng semantic vector search.
- `VITE_GOOGLE_MAPS_EMBED_API_KEY` chỉ dùng để nhúng bản đồ trong trang chi tiết; link directions từ tọa độ không yêu cầu key. Key nhúng là public nên cần giới hạn website/referrer và API trong Google Cloud.
- Backend lưu tọa độ latitude/longitude trên quán rồi dựng Maps URL từ tọa độ khi trả response; database không lưu một trường URL Maps riêng.

## Tính năng và giới hạn hiện tại

- Bài đánh giá có biểu cảm, phản hồi và báo cáo. Trang cá nhân có lịch sử báo cáo. Trang quản trị nằm tại `/quan-tri`.
- Trang Địa điểm có sơ đồ minh họa khu vực. Trang chi tiết có link chỉ đường và hỗ trợ bản đồ nhúng khi cấu hình API key.
- Upload ảnh và gửi đánh giá là hai yêu cầu riêng. Khi gửi đánh giá lỗi, form dùng lại URL ảnh đã tải lên để tránh tải trùng.

## Kiểm thử

```powershell
npm.cmd run build
npm.cmd test
npx.cmd playwright test
```

- Vitest: hợp đồng API, upload boundary, lỗi 401/ProblemDetails, lọc URL, request race, modal và hồi quy phân trang.
- Playwright: chạy Edge có sẵn (`channel: msedge`), dùng API interception chỉ trong test. Kiểm tra tìm kiếm, lọc, Back, login, favorites, profile, review CRUD/report, lỗi API, 3D/reduced motion và responsive. Không gửi request đến Backend/database. Nếu máy không có Edge, cần chủ động chọn trình duyệt đã cài trong cấu hình kiểm thử.
- Ảnh QA và trace lỗi được ghi trong `test-results/` và không đưa vào Git. Dữ liệu fixture trong `tests/` không được import vào ứng dụng.
- Kiểm thử với Backend thật cần dịch vụ sẵn sàng và dữ liệu/tài khoản kiểm thử do người phụ trách cung cấp. Kết quả fixture không được coi là đã xác nhận Backend/database thực tế.

## Triển khai

Bản giao diện Stitch gốc được lưu tại [legacy/code.original.html](legacy/code.original.html) để đối chiếu thiết kế.

### Vercel

- Khi import repository vào Vercel, đặt **Root Directory** là `frontend`; Vercel tự nhận diện Vite và build thư mục `dist`.
- `vercel.json` chuyển tiếp `/api/*` và `/uploads/*` tới backend, sau đó dùng `index.html` làm SPA fallback. Frontend tiếp tục gọi `/api`, không cần đặt URL localhost hay thêm Gemini API key vào Vercel.
- Backend dùng HTTPS tại `https://foodreview-vnu.duckdns.org`; endpoint `/api/areas` đã được kiểm tra trả HTTP 200 với chứng chỉ hợp lệ. Vercel proxy `/api/*` và `/uploads/*` qua kết nối HTTPS này.
- Nếu GitHub repo thuộc tài khoản cá nhân khác, chủ repo cần kết nối Git Integration của Vercel. Nếu deploy bằng tài khoản Vercel của cộng tác viên, có thể deploy source từ `frontend` bằng `npx.cmd vercel login`, `npx.cmd vercel` (preview), và `npx.cmd vercel --prod` (production). Thư mục liên kết `.vercel` là cục bộ và không đưa vào Git.

Với static host khác, triển khai nội dung `dist/` và cấu hình SPA fallback về `index.html`. Nếu gọi API khác origin, đặt `VITE_API_BASE_URL=https://your-api.example/api` trước build. Vite proxy chỉ dùng trong phát triển, không tự đi theo bản build.
