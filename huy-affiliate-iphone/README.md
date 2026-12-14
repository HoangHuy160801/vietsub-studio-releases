# Huy Affiliate Studio — bản iPhone 15 Pro Max

Bản riêng dạng **PWA** để dùng trên iPhone, tách khỏi bản PC. Luồng chính:

**Bỏ ảnh vào → nhập lệnh tiếng Việt → tạo video 9:16 → xuất gói đăng bài**

Đây không phải app App Store và không cần sideload. Cài bằng Safari → **Chia sẻ → Thêm vào Màn hình chính**.

## Cách mở/cài dễ nhất

### Cách A — mở qua PC cùng Wi-Fi, gửi gói về PC luôn

Trên PC cần có Node.js. Giải nén thư mục này, mở terminal tại thư mục app rồi chạy:

```bash
node pc-receiver.mjs
```

PC sẽ hiện địa chỉ kiểu `http://192.168.1.10:8787` và mã ghép nối 6 số.

Trên iPhone 15 Pro Max:

1. Kết nối cùng Wi-Fi với PC.
2. Mở địa chỉ PC hiện ra bằng **Safari**.
3. Bấm **Chia sẻ → Thêm vào Màn hình chính → Thêm**.
4. Trong app, vào **Cài đặt**, nhập địa chỉ PC + mã ghép nối.
5. Bấm **Kiểm tra PC**, sau đó **Gửi gói sang PC** khi cần.

Lưu ý: mở qua HTTP trong Wi-Fi nhà vẫn dùng app và thêm shortcut được, nhưng Safari thường không cho service worker chạy offline như bản HTTPS. Chỉ chạy bộ nhận PC trên Wi-Fi tin cậy và tắt bằng `Ctrl+C` khi dùng xong.

### Cách B — đưa lên HTTPS để cài PWA/offline tốt nhất

Đưa toàn bộ thư mục này lên một host tĩnh HTTPS như GitHub Pages, Cloudflare Pages hoặc Netlify. Sau đó mở link bằng Safari trên iPhone và **Thêm vào Màn hình chính**.

App là file tĩnh: host không nhận project/token của Huy. Token chỉ lưu local trên iPhone; khi tạo video, ảnh + prompt + token được gửi trực tiếp tới Hugging Face Space đã chọn.

Nếu bản iPhone mở qua HTTPS, Safari có thể chặn gửi gói tới PC HTTP trong mạng nhà vì mixed content. Khi đó dùng **Chia sẻ gói ZIP** qua AirDrop/Files, hoặc mở bản LAN từ PC để gửi trực tiếp.

## Cách làm video affiliate

1. Chuẩn bị ảnh mẫu đã mặc/cầm đúng sản phẩm, rõ mặt, rõ sản phẩm.
2. Trong app bấm **Chọn ảnh**, kéo thả hoặc dán ảnh.
3. Chọn cách về 9:16:
   - **Lấp đầy 9:16**: đầy khung, có thể cắt mép.
   - **Giữ trọn ảnh**: nền mờ, không mất sản phẩm.
4. Chọn mẫu **Cầm điện thoại trước gương**, nhảy trend, xoay, bước đi, cầm sản phẩm hoặc vuốt tóc.
5. Sửa lệnh tiếng Việt theo ý mình. App tự tạo prompt tiếng Anh; mở phần prompt nếu muốn sửa tay.
6. Điền tên sản phẩm, giá, hoa hồng và chi tiết thật. Bấm **Tự viết hook + kịch bản**.
7. Dán HF token Read trong **Cài đặt** nếu có. Không gửi token qua chat.
8. Bấm **Tạo video chuyển động thật**, giữ app mở, không khóa màn hình.
9. Xem clip, tải/chia sẻ, dựng bản đăng 15 giây nếu Safari hỗ trợ, hoặc xuất gói ZIP gửi PC để ghép giọng/phụ đề chắc ăn hơn.
10. Trước khi đăng TikTok: kiểm tra giá/hoa hồng, ghim đúng sản phẩm, bật nhãn AI + tiếp thị liên kết.

## Hugging Face FREE trên iPhone

App gọi trực tiếp các Hugging Face Space FREE bằng Gradio API từ trình duyệt:

- Wan2.2 của r3gm, Saravutw và zerogpu-aoti.
- LTX-Video distilled và LTX-2.5 của Lightricks làm dự phòng.
- Nguồn hết quota/không có GPU/lỗi trước khi GPU chạy sẽ ghi **“đã hết token hôm nay”** và tự chuyển nguồn FREE khác.
- Token chỉ lưu trong `localStorage` trên iPhone nếu Huy bật nhớ token. Đây không phải kho mã hóa native; hãy khóa iPhone và xóa token khi không dùng.
- Ảnh + prompt được gửi tới Space đã chọn để tạo video. Không đưa ảnh/tài liệu riêng tư không muốn gửi lên dịch vụ ngoài.

CORS của các Space đã được kiểm tra có phản chiếu Origin và cho phép header Authorization. Tuy vậy tạo video thật vẫn phụ thuộc quota ZeroGPU, hàng đợi, Space còn sống và schema không đổi. App không hứa chắc chắn ra video mỗi lần.

## Project và gói đăng bài

- Project, ảnh và video lưu bằng IndexedDB ngay trên iPhone.
- Bản nháp tự lưu; bấm **Lưu project** để giữ bản riêng.
- Safari/iOS có thể xóa dữ liệu website nếu lâu không dùng hoặc thiếu dung lượng. Project quan trọng hãy **Xuất gói ZIP** sao lưu.
- Gói ZIP gồm ảnh 9:16, ảnh gốc, lệnh tiếng Việt, prompt, negative prompt, thông tin sản phẩm, hook, kịch bản giọng đọc, CTA, caption, hashtag, checklist, project JSON và video nếu đã tạo.

## Giới hạn thật

- Không phải app native/App Store, không sideload.
- Không tự kết nối TikTok Shop, không tự đăng/ghim sản phẩm vì chưa có khóa API chính thức.
- Thời lượng 10/12/15/18/20 giây được tạo bằng 2/3/3/4/4 đoạn chuyển động thật nối tiếp; đoạn sau dùng khung cuối đoạn trước, Huy xem mẫu và bấm Đạt hoặc Tạo lại từng đoạn trước khi ghép. Tạo dài tốn nhiều lượt/quota FREE và lâu hơn. Nếu đoạn sau lỗi, app giữ đoạn đã xong để xuất phần đã có hoặc lặp đoạn cuối đủ thời lượng (ghi rõ phần lặp). Độ phân giải/chất lượng thật do Space FREE trả về; ảnh gửi nguồn tối đa 1080×1920 để tránh crash bộ nhớ iOS. Chất lượng xuất có 720×1280, 1080×1920 và **4K 2160×3840**; trên iPhone/iPad, app tự xuất 1080×1920 thay vì cấp phát canvas 4K làm Safari sập trang. Ảnh/lệnh được khôi phục sau reload.
- Bản dựng 15 giây trên iPhone là lặp clip + hook/giá/CTA, không có giọng đọc. Muốn giọng AI, phụ đề và mix nhạc đầy đủ thì gửi gói sang PC.
- Nguồn FREE có quota/hàng đợi, có thể hết token hôm nay. App không có nguồn trả phí.
- Kiểm tra điều khoản từng Space/model trước khi dùng thương mại, nhất là LTX-2.5.

## File trong thư mục

- `index.html`, `styles.css`, `app.js`: giao diện iPhone.
- `core.js`: dịch lệnh, viết nội dung, đóng ZIP.
- `hf.js`: gọi Hugging Face Space FREE và tự chuyển nguồn.
- `manifest.webmanifest`, `sw.js`, `icons/`: PWA/cài màn hình chính/offline app shell.
- `pc-receiver.mjs`: mở app qua Wi-Fi và nhận gói ZIP về PC.
- `tests/`: kiểm thử local.
