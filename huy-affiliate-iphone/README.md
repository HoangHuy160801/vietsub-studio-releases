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

App gọi trực tiếp các Hugging Face Space FREE bằng Gradio API từ trình duyệt. Chuỗi failover hiện tại:

1. Wan2.2 — r3gm
2. Wan2.2 14B — Upsampler
3. Wan2.2 Pro — prashant-AI-ML
4. LTX-Video distilled — Lightricks
5. LTX-2.5 — Lightricks
6. LTX-2.3 — Lightricks
7. LTX-2 Turbo — alexnasa
8. LTX-2.3 Studio — techfreakworm
9. Wan2.2 — deamicis
10. Wan2.2 Lightning — petrovic111
11. Wan2.2 Lightning — Saravutw
12. Wan2.2 — zerogpu-aoti

- Nếu 3 nguồn FREE khác nhau cùng báo hết quota ZeroGPU, app dừng sớm thay vì thử hết 12 nguồn và hiện một thông báo duy nhất theo trạng thái token: chưa lưu token, token chưa kiểm tra, token hợp lệ nhưng hết quota tài khoản, hoặc token lỗi. Guardrail, lỗi schema/mạng và Space ngủ vẫn tự chuyển nguồn.
- Thêm nhiều Space giúp tránh một Space chết/đổi schema/bị guardrail, nhưng **không đảm bảo vượt quota ZeroGPU theo tài khoản Hugging Face**: nhiều Space vẫn có thể dùng chung quota của token/tài khoản. Nếu tất cả đều báo hết quota, cần chờ quota reset hoặc dùng luồng Meta AI thủ công.
- Token chỉ lưu trong `localStorage` trên iPhone nếu Huy bật nhớ token. Đây không phải kho mã hóa native; hãy khóa iPhone và xóa token khi không dùng.
- Ảnh + prompt được gửi tới Space đã chọn để tạo video. Không đưa ảnh/tài liệu riêng tư không muốn gửi lên dịch vụ ngoài.

CORS, schema và upload của các nguồn mới đã được kiểm tra từ origin GitHub Pages của app. Queue ẩn danh của các nguồn mới cũng đã vào được hàng đợi/GPU rồi báo hết quota ẩn danh, nên chưa xác nhận được video hoàn chỉnh bằng token/quota thật của Huy. Tạo video thật vẫn phụ thuộc quota ZeroGPU, hàng đợi, Space còn sống và schema không đổi. App không hứa chắc chắn ra video mỗi lần.

### License và chạy local

- **Wan2.2**: Apache-2.0, dùng thương mại tốt. Bản TI2V-5B chính thức cần khoảng 24GB VRAM với offload; bản A14B cần GPU lớn hơn nhiều. Không chạy thực tế trên iPhone hoặc GTX 1650 4GB.
- **LTX/LTX-2.x**: Community License; miễn phí thương mại khi doanh thu hằng năm dưới 10 triệu USD, trên ngưỡng cần license trả phí. Model local cần GPU lớn/quantization/offload, không chạy trên iPhone hoặc GTX 1650 4GB.
- **CogVideoX-5B**: Space còn sống nhưng license thương mại riêng, cần đăng ký; khung gốc thiên ngang 720×480, chất lượng/kiểm soát dọc kém hơn Wan/LTX nên không đưa vào chuỗi tự động.
- **HunyuanVideo 1.5**: Space còn sống nhưng license Tencent loại trừ EU/UK/South Korea và local cần tối thiểu khoảng 14GB VRAM với offload; không đưa vào chuỗi tự động, nhất là khi Huy đang ở London.
- **Stable Video Diffusion**: Space còn sống nhưng không có prompt, chuyển động/kiểm soát hành động yếu và license có điều kiện; không đưa vào chuỗi tự động.
- **Mochi/AnimateDiff**: Space Mochi kiểm tra bị runtime error và chủ yếu text-to-video; AnimateDiff Lightning còn sống chỉ text-to-video, bản image-init bị paused. Mã nguồn local của các model này cũng cần GPU lớn hơn GTX 1650 4GB cho chất lượng dùng được.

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
- Kiểm tra điều khoản từng Space/model trước khi dùng thương mại; Wan2.2 là Apache-2.0, LTX có ngưỡng doanh thu của Community License.

## File trong thư mục

- `index.html`, `styles.css`, `app.js`: giao diện iPhone.
- `core.js`: dịch lệnh, viết nội dung, đóng ZIP.
- `hf.js`: gọi Hugging Face Space FREE và tự chuyển nguồn.
- `manifest.webmanifest`, `sw.js`, `icons/`: PWA/cài màn hình chính/offline app shell.
- `pc-receiver.mjs`: mở app qua Wi-Fi và nhận gói ZIP về PC.
- `tests/`: kiểm thử local.
