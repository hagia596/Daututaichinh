# Backend chung cho Sàn Chứng Khoán Ảo — Cloudflare Workers + D1 (MIỄN PHÍ)

Bản Pages hiện tại là web tĩnh: mỗi máy lưu dữ liệu riêng trong trình duyệt
(localStorage), nên công ty/tiền/chat người này máy khác không thấy.
Backend này cho mọi người chơi chung **1 sàn thật**: tài khoản, tiền, cổ phiếu,
công ty, chat, bảng vinh danh đều lưu chung trong 1 database D1 trên cloud.

## Kiến trúc

```
Người chơi (daututaichinh.pages.dev)
        │  fetch JSON (CORS mở)
        ▼
Cloudflare Worker "daututaichinh-api"  (worker.js, không cần máy chủ riêng)
        │  binding DB
        ▼
Cloudflare D1 "daututaichinh-db"  (SQLite trên cloud, free tier)
```

- **Worker** (`backend/worker.js`): 1 file duy nhất, không cần cài thư viện.
  Nhận API JSON, băm mật khẩu bằng SHA-256, cấp token đăng nhập 30 ngày.
- **D1** (`backend/schema.sql`): các bảng `users`, `companies`, `bots`,
  `chat`, `trades`, `funds`, `cofunds`, `ma_offers`, `asset_prices`, `meta`.
- **Sang phiên mới**: server tự đổi phiên lúc 00:00 giờ Nhật khi có người gọi
  API — giá biến động ±7%, cổ tức, bot làm việc/mua bán/chat, trừ 185.000đ
  sinh hoạt, đói ăn quá 3 phiên thì xóa acc, lãi tiết kiệm/vay, tiền thuê nhà/xe.

## API (đều bắt đầu bằng `/api/`)

| Endpoint | Mô tả |
|---|---|
| `GET /api/health` | Kiểm tra backend sống không, số người chơi/công ty |
| `POST /api/register` | `{username, password}` — random 1 trong 4 việc, 1.000.000đ |
| `POST /api/login` | `{username, password}` — trả về token |
| `GET /api/market` | Bảng giá chung, nến, phiên, sự kiện, giá nhà/xe |
| `GET /api/state` | Toàn bộ trạng thái chung (công ty, bot, chat, quỹ, góp vốn, vinh danh) |
| `GET /api/me` | Hồ sơ đầy đủ của mình (cần token) |
| `POST /api/work` | `{hours}` — làm việc, tối đa 8h/phiên |
| `POST /api/buy` | `{sym, qty}` — mua, phí 0,15% |
| `POST /api/sell` | `{sym, qty}` — bán, phí 0,15% |
| `POST /api/company/create` | `{name, sym, capital}` — IPO: góp 20%, nắm 51% (5.100 cp) |
| `GET /api/company/:sym` | Chi tiết 1 công ty |
| `POST /api/chat/send` | `{text}` — gửi chat thế giới |
| `GET /api/chat` | 30 tin chat mới nhất |
| `GET /api/leaderboard` | Top 20 nhiều tiền nhất + kiếm tiền tuần nhiều nhất |
| `POST /api/boost` | **Chỉ @hagiabinh**: tổng tài sản về đúng 100.000.000.000đ, không tính thu nhập tuần |
| `POST /api/sync` | Đồng bộ trạng thái mở rộng của mình (ngân hàng, nhiệm vụ, lệnh chờ, bán khống, nhà/xe, quỹ, avatar...) lên server |

## Cách deploy — làm trên Cloudflare Dashboard (không cần biết code)

Tài khoản Cloudflare: **Kid1530.n@gmail.com** (đã có project Pages `daututaichinh`).

### Bước 1 — Tạo D1 database (2 phút)

1. Vào Cloudflare Dashboard → **Workers & Pages** → **D1 SQL Database**
   (hoặc menu bên trái mục **Storage → D1**).
2. Bấm **Create database**, đặt tên **`daututaichinh-db`**, bấm **Create**.
3. Mở database vừa tạo → tab **Console** (hoặc **Query**).
4. Mở file `backend/schema.sql` trong repo, copy toàn bộ nội dung, dán vào
   ô SQL Console, bấm **Execute**. Thấy báo thành công là xong.
   (Worker cũng tự tạo bảng khi chạy lần đầu, nhưng chạy schema trước cho chắc.)
5. Vẫn ở trang database, copy **`Database ID`** (dãy ký tự dài) — cần ở bước 3.

### Bước 2 — Tạo Worker (3 phút)

1. Vào **Workers & Pages** → bấm **Create** → chọn **Worker** (hoặc **Create Worker**).
2. Đặt tên Worker là **`daututaichinh-api`**, bấm **Deploy** (deploy bản mẫu trước).
3. Mở Worker vừa tạo → bấm **Edit code** (hoặc **</> Edit**).
4. Xóa hết code mẫu, copy toàn bộ file `backend/worker.js` trong repo, dán vào, bấm **Deploy**.
5. Worker sẽ có địa chỉ dạng:
   `https://daututaichinh-api.<tên-miền-phụ-của-bạn>.workers.dev`
   (phần `<tên-miền-phụ-của-bạn>` là subdomain Workers của tài khoản bạn,
   xem ở trang Workers hoặc trong URL Worker). **Copy lại URL này.**

### Bước 3 — Nối D1 vào Worker (1 phút)

1. Trong trang Worker `daututaichinh-api` → tab **Settings** → mục **Bindings**
   → **Add binding** → chọn **D1 Database**.
2. **Variable name** điền đúng: **`DB`**
   (phải đúng chữ `DB` vì code dùng `env.DB`).
3. **D1 database** chọn **`daututaichinh-db`**.
4. Bấm **Deploy** lại để Worker nhận binding.
   (Nếu dùng wrangler thì sửa `database_id` trong `backend/wrangler.toml`
   thành Database ID đã copy ở bước 1 rồi chạy `wrangler deploy`.)

### Bước 4 — Nối web Pages vào backend (1 phút)

1. Mở web **https://daututaichinh.pages.dev** trên điện thoại/máy tính.
2. Đăng nhập tài khoản, vào mục **👤 Tài khoản**.
3. Xuống mục **🌐 Backend chung (chơi chung 1 sàn)**, dán URL Worker ở bước 2
   vào ô (vd: `https://daututaichinh-api.kid1530-n.workers.dev`),
   bấm **Kết nối backend**.
4. Thấy dòng xanh **"🟢 ĐANG CHƠI CHUNG — đã nối backend"** là xong.
   Từ giờ: đăng ký/đăng nhập, bảng giá, mua/bán, tạo công ty, chat, vinh danh
   đều qua backend chung — máy nào cũng thấy công ty bạn tạo.

## Kiểm tra nhanh

Mở trên trình duyệt (hoặc điện thoại) địa chỉ:

```
https://daututaichinh-api.<tên-miền-phụ-của-bạn>.workers.dev/api/health
```

Thấy `{"ok":true,"online":true,...}` là backend đã chạy.

## Lưu ý quan trọng

- **Chưa làm xong 4 bước trên thì web vẫn ở chế độ offline riêng máy**
  (dòng "⚪ Chưa nối backend chung"), mọi tính năng vẫn chạy như cũ, chỉ là
  mỗi máy 1 sàn riêng.
- Tài khoản tạo ở chế độ offline (localStorage) **không tự chuyển sang
  backend được** — sau khi nối backend, mỗi người đăng ký lại 1 tài khoản
  trên sàn chung (dùng đúng tên cũ cũng được).
- Tài khoản `@hagiabinh` trên sàn chung bắt đầu lại từ 1.000.000đ như mọi
  người, vào mục Tài khoản bấm **"Nâng tài sản lên 100 tỷ"** để về đúng 100 tỷ.
- Mật khẩu lưu dạng băm SHA-256 (có thêm tên tài khoản làm muối), không lưu
  mật khẩu gốc. Token đăng nhập có hạn 30 ngày.
- Free tier Cloudflare: Workers 100.000 request/ngày, D1 5 GB lưu trữ —
  đủ cho sàn nhỏ vài trăm người chơi. Vượt giới hạn thì Worker trả lỗi,
  web tự rơi về chế độ offline chứ không mất dữ liệu local.
- Không mua thêm gì, không cần thẻ ngân hàng cho cả Workers lẫn D1.
