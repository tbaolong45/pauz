# Pauz – chống doom-scrolling

Web app v1: Mini training, bình thời gian & đổi điểm, Lock-in học (một mình / phòng nhóm), nhóm bạn (chat + xếp hạng tuần + streak nhóm), hồ sơ & thống kê, FAQ.
Quyết định nghiệp vụ: [docs/DECISIONS.md](docs/DECISIONS.md).

**Dùng thử:** https://tbaolong45.github.io/pauz/ (đăng ký bằng email, không cần xác nhận). Video demo: [docs/demo/demo-v1.mp4](docs/demo/demo-v1.mp4).

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `web/` | React + TypeScript (Vite). Dùng lại cho popup extension và vỏ Android (Capacitor) sau này. |
| `supabase/migrations/` | Schema + RLS + toàn bộ luật tính điểm (hàm Postgres). Client không tự ghi điểm. |
| `supabase/seed/questions.json` | Bộ câu hỏi để nhóm duyệt (trường `review` khác null = cần duyệt). |
| `supabase/seed.sql` | Sinh từ JSON bằng `node scripts/build-seed.mjs`, đừng sửa tay. |
| `supabase/tests/` | Test pgTAP cho luật điểm và chống gian lận. |

Toán và "Tay nhanh hơn não" (Stroop / Flanker / Go-No-go) do server sinh tự động, cấp 1–4.

## Chạy local

Cần Docker và Node 20+.

```sh
npx supabase start            # Postgres + Auth + Realtime local (lần đầu tải image hơi lâu)
npx supabase db reset         # chạy migration + seed câu hỏi
cd web
cp .env.example .env.local    # điền VITE_SUPABASE_ANON_KEY từ `npx supabase status`
npm install
npm run dev                   # http://127.0.0.1:5173
```

- Đăng ký bằng email chạy ngay ở local (không cần xác nhận email).
- Đăng nhập Google: cần bật provider Google trong Supabase (Dashboard > Authentication > Providers) với Client ID / Secret của nhóm.

## Kiểm tra

```sh
npx supabase test db          # 29 test pgTAP: điểm câu, combo, giá đổi, điểm học, RLS, phòng học x1.1
cd web && npm run build && npm run lint
```

## Sửa bộ câu hỏi

1. Sửa `supabase/seed/questions.json` (mỗi câu: `topic`, `level` 1–4, `prompt`, `options`, `answer` là chỉ số từ 0, `review`).
2. `node scripts/build-seed.mjs` (script tự kiểm tra cấp, đáp án, phương án trùng).
3. `npx supabase db reset` ở local, hoặc chạy `supabase/seed.sql` trên dự án cloud.

## Đưa lên cloud (bản dùng thử)

Web được host trên GitHub Pages, backend là một project Supabase cloud.

1. **Supabase:** `npx supabase link --project-ref <ref>` rồi `npx supabase db push --include-seed` (chạy migration và nạp `supabase/seed.sql`). Trong Authentication: tắt "Confirm email" (giới hạn gửi mail của gói free rất thấp), đặt Site URL và Redirect URLs là link GitHub Pages.
2. **GitHub:** thêm 2 repository variables `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (Project Settings > API). Bật Pages với source "GitHub Actions".
3. Mỗi lần push vào `main`, workflow `.github/workflows/pages.yml` tự build `web/` với base `/<tên repo>/` và deploy.

Nút "Tiếp tục với Google" chỉ hiện khi build với `VITE_ENABLE_GOOGLE=true` (bản Pages hiện tắt vì project cloud chưa bật provider Google).

Build tay cho host khác: `VITE_BASE=/ npm run build` trong `web/`, host `web/dist` và cấu hình SPA fallback về `index.html`.

## Chưa có trong v1

- Chặn MXH, trừ phút trong bình, màn hình khóa, bỏ cuộc (10 phút, 3 lần/ngày), mục tiêu mỗi lần lướt: thuộc **extension** và **Android** (giai đoạn 2–3). Server đã có sẵn cột `scroll_seconds` và `giveups`.
- Ghép Buddy ẩn danh, thử thách nhóm hằng tuần + Weekly Wrap, Share Card / khung viền, OTP chống gỡ app, push (FCM).
- Nhập mức dùng nền (baseline) cho người chỉ dùng web.
- Nhóm 3 (Đọc hiểu): chờ nhóm gửi đoạn văn.
