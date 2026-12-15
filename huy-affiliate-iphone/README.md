# Huy Affiliate Studio — iPhone v2.2 (Win-Win thời trang nữ)

Bản PWA riêng cho iPhone 15 Pro Max/Safari, tách khỏi bản PC. Luồng chính v2.2:

**Check thời trang nữ Win-Win hằng ngày → chấm điểm hoa hồng/giá/đánh giá/lượt bán/tồn kho/độ hợp AI mặc đúng đồ → chọn sản phẩm → tạo hook/kịch bản/lệnh Meta AI-Gemini → làm video AI → theo dõi đã làm/đã đăng/đã ghim**

Không phải app App Store, không sideload. Cài bằng Safari → **Chia sẻ → Thêm vào Màn hình chính**. Cần host HTTPS (GitHub Pages…) để PWA/offline và IndexedDB ổn định nhất; hoặc mở qua PC cùng Wi-Fi bằng `node pc-receiver.mjs` (HTTP LAN: Safari thường không cho service worker offline, chỉ dùng Wi-Fi tin cậy).

## Win-Win thời trang nữ v2.2

- Màn hình đầu chỉ tập trung một việc: checklist hằng ngày, sản phẩm cần check, danh sách theo dõi và điểm Win-Win 100.
- Thêm sản phẩm bằng dán link, ảnh chụp màn hình (Gemini FREE đọc số nhìn thấy nếu đã lưu key) hoặc nhập tay.
- Điểm gồm hoa hồng 25, giá 10, đánh giá/uy tín 12, lượt bán 13, tồn kho/size/màu 10, độ hợp video AI mặc đúng đồ 20, trend 5, ít đổi trả 5.
- Lịch sử check theo ngày, nhắc check/làm video/đăng/ghim trong app, trạng thái chưa làm/đang làm/đã có video/đã đăng/đã ghim/bỏ qua.
- Nút **Đưa vào làm video AI** tự điền sản phẩm, hook/kịch bản/caption và lệnh Meta AI vào studio thu gọn phía dưới.
- Không có luồng xin/nhận sản phẩm dùng thử.
- **Kết nối TikTok** là mục thu gọn: chỉ quét tự động khi có backend HTTPS + app/scope Affiliate Creator được TikTok duyệt. Chưa có thì app báo rõ và dùng link/ảnh chụp/nhập tay. Xem `TIKTOK-CONNECT.md` và `backend/`.

## Cách dùng studio video

1. **Hàng đợi project**: mỗi sản phẩm là 1 project, tự lưu trên iPhone, mở lại app là khôi phục đúng bước đang dở. Tối đa 12 project để tránh đầy bộ nhớ.
2. **Sản phẩm**: dán link (chỉ lưu kèm — Gemini không tự đọc được link TikTok/Shopee bị chặn), chọn/dán ảnh sản phẩm hoặc ảnh nhân vật + sản phẩm, điền tên/giá/hoa hồng/chi tiết thật nếu biết.
3. **Gemini FREE**: lấy key miễn phí (không cần thẻ) ở [aistudio.google.com/apikey](https://aistudio.google.com/apikey), dán vào app, bấm **Lưu key** (app tự kiểm tra kết nối). Bấm **Gemini phân tích + viết hết**. Sửa lại chữ theo gu, copy caption/kịch bản.
4. **Meta AI**: bấm **Chuẩn bị ảnh 9:16 + copy lệnh** (hoặc **Chia sẻ ảnh + lệnh**), rồi **Mở meta.ai**: tải ảnh lên → dán lệnh → **Animate**. App không tự đăng nhập/điều khiển tài khoản Meta AI.
5. **Dựng/xuất**: tải clip Meta AI về, bấm **Nhập clip** — app lặp nối tiếp cho đủ 10/12/15/18/20 giây, xuất 720/1080 (4K xem giới hạn dưới).
6. **Gói đăng bài ZIP**: video + ảnh 9:16 + caption/hook/kịch bản/hashtag/prompt/lịch đăng/kiểm tra nội dung/checklist/project JSON. Trước khi đăng: kiểm tra giá/hoa hồng, ghim đúng sản phẩm, bật nhãn AI + tiếp thị liên kết.

## Gemini FREE: model, quota, bảo mật key

- App **khóa whitelist chỉ model free-tier**: `gemini-3.5-flash-lite` (mặc định, quota ngày cao nhất), `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.1-flash-lite`. Không có model trả phí trong app, hết quota app báo rõ chứ không tự chuyển sang trả phí.
- Quota free tính **theo project Google, không theo key** (tạo thêm key cùng project không thêm quota), giới hạn thật xem trong AI Studio, thường reset theo ngày giờ Pacific. App đếm số lần gọi hôm nay trên máy để Huy ước lượng.
- Gemini không bịa giá/hoa hồng/công dụng ngoài thông tin Huy nhập; phần chưa chắc được đưa vào mục "cần Huy kiểm tra". Lịch đăng chỉ là gợi ý thử nghiệm.
- **Bảo mật key trên PWA**: key chỉ lưu trong `localStorage` trên chính iPhone này, **không mã hóa** như kho khóa native — ai cầm máy mở app cũng có thể dùng key. App chỉ gửi key thẳng tới `generativelanguage.googleapis.com` (header, không nằm trong URL), không đưa key vào ZIP/project. Nên khóa iPhone, giới hạn key chỉ cho Gemini API trong AI Studio, xóa key khi không dùng, không gửi key qua chat. Ảnh/nội dung gửi cho Gemini free-tier có thể được Google dùng để cải thiện sản phẩm theo điều khoản của Google.
- Lỗi key/quota/model/quyền/mạng đều hiện tiếng Việt kèm cách xử lý. Kiểm tra kết nối chỉ đọc thông tin model, không tốn lượt tạo nội dung.

## Project, bộ nhớ, 4K

- Project + nội dung chữ + ảnh 9:16 đã nén lưu IndexedDB; **clip/video lớn không lưu vào project** (chỉ giữ trong phiên mở app) để tránh sập Safari. Video xong hãy tải/chia sẻ/đóng ZIP ngay. Clip nhập trên 300MB bị chặn; video trên 90MB không đưa vào ZIP (tải riêng) để tránh hết bộ nhớ.
- Bước đang làm dở mà Safari tải lại sẽ được đánh dấu "bị gián đoạn" để làm lại, không mất nội dung đã nhập.
- **4K dọc 2160×3840**: trên iPhone/iPad app tự xuất **1080×1920** và báo rõ, vì cấp phát canvas 4K + MediaRecorder từng làm Safari sập trang thật. Không xuất file 4K giả. Nguồn thấp hơn chất lượng xuất có thể mờ; phóng lên không tạo thêm chi tiết thật.
- Safari/iOS có thể xóa dữ liệu website nếu lâu không dùng/thiếu dung lượng — project quan trọng hãy đóng ZIP sao lưu.

## Tùy chọn phụ: HF FREE

Đường tạo chuyển động Hugging Face FREE của bản cũ được giữ trong mục thu gọn **"Tùy chọn phụ"** ở bước 4: nhiều Space Wan2.2/LTX failover, hết quota ZeroGPU thì dừng sớm và báo "đã hết token hôm nay", không có nguồn trả phí. Nhiều Space vẫn dùng chung quota theo tài khoản/token nên không đảm bảo ra video; đường chính v2.0 là Meta AI. Token HF chỉ lưu local trên iPhone như key Gemini. Kiểm tra license từng model trước khi dùng thương mại (Wan2.2 Apache-2.0; LTX Community License có ngưỡng doanh thu).

## Giới hạn thật

- Chưa test với Gemini key thật/tài khoản Meta AI thật của Huy trong môi trường phát triển; đã test bằng mock Gemini + smoke test giao diện. Quota/model free có thể bị Google thay đổi.
- Không tự kết nối TikTok Shop, không tự đăng/ghim sản phẩm (chưa có API chính thức cho tài khoản affiliate).
- Meta AI tạo chuyển động theo điều khoản/quota tài khoản của Huy; app chỉ chuẩn bị ảnh + lệnh và dựng clip Huy tải về.
- Bản dựng trên iPhone là lặp clip cho đủ thời lượng + gói chữ, chưa có giọng đọc AI; muốn giọng/phụ đề đầy đủ thì dùng gói ZIP sang PC.

## File trong thư mục

- `index.html`, `styles.css`, `app.js`: giao diện + luồng iPhone, project/hàng đợi IndexedDB, dựng/xuất, ZIP.
- `gemini.js`: Gemini FREE whitelist, gọi API, lỗi tiếng Việt (mock được khi test).
- `projects.js`: trạng thái từng bước, hàng đợi, sanitize project cho ZIP.
- `winwin.js`, `winwin-ui.js`: chấm điểm/lịch sử/checklist Win-Win thời trang nữ.
- `tiktok-ui.js`, `backend/tiktok-backend.mjs`, `TIKTOK-CONNECT.md`: kết nối TikTok chính thức qua backend, không để secret trong PWA.
- `core.js`: dịch lệnh, viết nội dung dự phòng, đóng ZIP.
- `hf.js`: Hugging Face Space FREE dự phòng + tự chuyển nguồn.
- `manifest.webmanifest`, `sw.js` (cache `huy-affiliate-iphone-v2.2.0`), `icons/`: PWA.
- `pc-receiver.mjs`: mở app qua Wi-Fi nhà.
- `tests/`: `core.test.mjs`, `gemini.test.mjs` (mock Gemini), `ui.test.mjs`, `dom-smoke.mjs` (chạy app.js với DOM/IndexedDB giả, gồm reload khôi phục).
