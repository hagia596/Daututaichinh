# Sàn Chứng Khoán Ảo — daututaichinh

Web mua bán cổ phiếu giả, chạy hoàn toàn trên trình duyệt (không cần máy chủ).

**Link web:** https://daututaichinh.pages.dev

## Cách chơi

- **Đăng ký / đăng nhập:** tạo tài khoản, hệ thống random 1 trong 4 công việc
  (Công nhân 30.000đ/giờ, Giao hàng 45.000đ/giờ, Văn phòng 60.000đ/giờ,
  Kỹ sư 100.000đ/giờ). Mỗi acc chỉ có 1 việc, không đổi được. Acc mới có 1.000.000đ.
- **Làm việc:** tối đa 8 giờ/phiên, 1 ngày thực = 1 phiên (tự sang phiên lúc 00:00 giờ Nhật).
- **Mua / bán cổ phiếu:** 12 công ty Admin (Thực phẩm FMC, Điện POW, Nước WTR,
  Năng lượng, Dược, Bán lẻ, Vận tải, Viễn thông, Bất động sản HOM, Thời trang FAS...),
  biên độ ±7%/phiên, phí giao dịch 0,15%, có cổ tức, nến giá nhảy mỗi giây.
- **Mở công ty & IPO:** góp 20% vốn điều lệ, nắm 51% cổ phần sáng lập, 49% còn lại
  chào bán ra công chúng. Chủ công ty đăng tin tốt/xấu (tốn phí, bị khóa bán chống
  thao túng), bơm/rút vốn.
- **Nhân vật 2D (SVG):** nam/nữ, đổi da, tóc, mũ, kính, mặc trang phục đã mua,
  nhà theo cấp (phòng trọ → chung cư → nhà lầu → biệt thự), xe máy / ô tô 800 triệu.
- **Mua sắm:** mua đồ ăn, quần áo, nhà, xe — tiền chảy vào công ty đầu ngành
  tương ứng và đẩy giá cổ phiếu ngành đó lên.
- **Sinh hoạt:** trừ 185.000đ/ngày. **Không mua đồ ăn quá 3 phiên liên tiếp là
  nhân vật NGỦM và mất tài khoản.**
- **Vinh danh:** bảng người nhiều tiền nhất và bảng kiếm tiền tuần nhiều nhất
  (kèm 100 bot giao dịch tự động).
- **Chat thế giới** với bot và người chơi khác trên cùng máy.

## Deploy lên Cloudflare Pages (miễn phí)

Project Pages tên `daututaichinh` đã tạo sẵn, địa chỉ `daututaichinh.pages.dev`.

1. Repo GitHub này đã có sẵn file `index.html` ở gốc — Cloudflare Pages
   chỉ cần vậy là chạy (Framework preset: **None**, Build command: để trống,
   Output directory: `/`).
2. Trên Cloudflare Dashboard → **Workers & Pages** → mở project
   `daututaichinh` → **Settings → Builds & deployments** → **Connect to Git**,
   chọn tài khoản GitHub `hagia596` và repo `daututaichinh`, branch `main`.
3. Bấm **Save and Deploy**. Mỗi lần push code mới lên repo, Pages tự deploy lại.
4. Mở https://daututaichinh.pages.dev để kiểm tra web chạy.

## Lưu ý quan trọng

Bản này là **web tĩnh**: dữ liệu mỗi người chơi lưu trong trình duyệt của
chính người đó (localStorage). Hai người chơi trên hai máy khác nhau sẽ
**không thấy** giao dịch/chat/công ty của nhau — muốn chơi chung một sàn thật
(cùng bảng giá, cùng chat, cùng bảng vinh danh) cần thêm một máy chủ backend
chung (ví dụ deploy bản fullstack lên Railway/Render, hoặc Cloudflare
Workers + D1). Bản fullstack gốc của sàn (Bun + SQLite) không chạy được
trên Pages.
