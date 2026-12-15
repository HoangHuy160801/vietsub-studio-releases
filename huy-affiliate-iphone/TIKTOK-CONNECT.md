# Kết nối TikTok Shop cho Win-Win thời trang nữ

## Trả lời ngắn

Đăng nhập TikTok trên điện thoại **không tự cho app quyền quét TikTok Shop**. Muốn quét tự động phải có:

1. App đăng ký trong **TikTok Shop Partner Center**.
2. App Key/App Secret và các scope Affiliate Creator được TikTok duyệt.
3. Backend HTTPS giữ App Secret, nhận callback, đổi `code` lấy token và ký request.
4. Huy bấm **Kết nối TikTok** trong PWA, đăng nhập/ủy quyền trên trang TikTok chính thức.

Khi chưa có các mục trên, app báo rõ **chưa quét tự động** và dùng dán link/ảnh chụp/nhập tay. App không dùng cookie, mật khẩu, session lậu hay giả vờ đã kết nối.

## Kiến trúc đã chuẩn bị

```text
iPhone PWA
  -> POST backend /api/tiktok/auth/start
  -> backend tạo state chống CSRF, trả URL ủy quyền TikTok
  -> Huy đăng nhập/ủy quyền trên TikTok
  -> TikTok redirect về backend /api/tiktok/callback?code=...&state=...
  -> backend đổi code tại auth.tiktok-shops.com/api/v2/token/get
  -> backend lưu access/refresh token mã hóa, redirect về PWA với handoff dùng một lần
  -> PWA đổi handoff lấy session riêng của backend
  -> backend ký HMAC-SHA256 và gọi Affiliate Creator API
```

PWA chỉ lưu địa chỉ backend công khai và session của backend. **App Secret và token TikTok không nằm trong PWA.**

## API backend mẫu

File: `backend/tiktok-backend.mjs` (Node.js, không cần thư viện ngoài).

- `GET /health`
- `GET /api/tiktok/status`
- `POST /api/tiktok/auth/start`
- `GET /api/tiktok/callback`
- `POST /api/tiktok/handoff`
- `POST /api/tiktok/disconnect`
- `POST /api/tiktok/products/search`
  - Gọi `POST /affiliate_creator/202405/open_collaborations/products/search`
  - Lọc từ khóa, mã danh mục, khoảng giá, hoa hồng tối thiểu; sắp xếp theo hoa hồng/tỷ lệ/bán chạy/giá.
  - Chỉ trả sản phẩm **open collaboration** trong vùng creator được phép quảng bá, không phải toàn bộ TikTok Shop.
- `POST /api/tiktok/orders`
  - Gọi `POST /affiliate_creator/202410/orders/search`
  - Tóm tắt đơn/SKU, hoa hồng ước tính và thực nhận nếu scope cho phép.

Chạy local để test giao diện/mock:

```bash
TIKTOK_MOCK=1 PORT=8787 node backend/tiktok-backend.mjs
```

Dữ liệu mock luôn ghi rõ **MOCK**, không phải dữ liệu TikTok thật.

## Cấu hình backend thật

Xem `backend/.env.example`. Bắt buộc:

- `TIKTOK_APP_KEY`
- `TIKTOK_APP_SECRET`
- `TIKTOK_CALLBACK_URL=https://.../api/tiktok/callback`
- `PWA_URL=https://hoanghuy160801.github.io/vietsub-studio-releases/huy-affiliate-iphone/`
- `ALLOWED_ORIGINS=https://hoanghuy160801.github.io`
- `TIKTOK_DATA_FILE` + `TIKTOK_ENCRYPTION_KEY` để lưu token mã hóa AES-256-GCM.

Backend phải chạy HTTPS công khai để TikTok gọi callback và iPhone gọi API. GitHub Pages chỉ host PWA tĩnh, không chạy backend/giữ secret được. Cần một máy chủ/serverless HTTPS riêng; kiểm tra chi phí/quota trước khi chọn nơi deploy, không tự bật gói trả phí.

URL ủy quyền creator mặc định trong mẫu là `https://shop.tiktok.com/alliance/creator/auth` với `app_key` + `state`. Trước khi dùng thật phải xác nhận lại URL đúng vùng/loại app trong Partner Center và ghi đè bằng `TIKTOK_CREATOR_AUTH_URL` nếu TikTok yêu cầu khác.

## Đăng ký app và xin scope

Trong TikTok Shop Partner Center:

1. Tạo app loại dành cho **Affiliate Creator / creator tool**, không phải seller app.
2. Khai báo callback HTTPS của backend đúng từng ký tự.
3. Mô tả rõ mục đích: giúp creator đã ủy quyền tìm sản phẩm thời trang nữ open collaboration, chấm điểm hoa hồng/giá/lượt bán, tạo nội dung video AI và xem đơn/hoa hồng của chính creator.
4. Xin quyền tối thiểu, tên hiển thị có thể khác theo vùng; đối chiếu mã scope trong Partner Center trước khi gửi duyệt:
   - Affiliate Information / hồ sơ creator: thường gặp `creator.affiliate.info`.
   - Read Creator Affiliate Collaborations: thường gặp `creator.affiliate_collaboration.read`.
   - Quyền đọc đơn/hoa hồng affiliate của creator nếu Partner Center tách scope riêng.
   - Chỉ xin thêm quyền showcase/tracking link khi thật sự triển khai các tính năng đó.
5. Chuẩn bị trang chính sách quyền riêng tư, điều khoản, video/ảnh demo luồng ủy quyền, cách ngắt kết nối và xóa dữ liệu.
6. Chờ TikTok duyệt app/scope. Có App Key chưa đủ nếu scope chưa được duyệt hoặc tài khoản creator không đủ điều kiện/vùng.

Không ghi App Secret vào GitHub, PWA, ảnh chụp hay chat. Chỉ đặt trong biến môi trường của backend.

## Giới hạn dữ liệu

- API tìm sản phẩm chỉ gồm open collaboration mà creator được phép xem trong vùng đăng ký affiliate.
- `units_sold` có thể vắng nếu creator chưa cho phép chia sẻ dữ liệu chính xác.
- API không bảo đảm có đủ đánh giá, size/màu/tồn từng SKU; app vẫn yêu cầu Huy kiểm tra trước khi làm/đăng video.
- Đơn/hoa hồng chỉ lấy được nếu app được duyệt scope tương ứng và token thuộc đúng creator.
