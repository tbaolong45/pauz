# Pauz – chống doom-scrolling

Web app v1: Mini training, bình thời gian & đổi điểm, Lock-in học (một mình / phòng nhóm), nhóm bạn (chat + xếp hạng tuần + streak nhóm), hồ sơ & thống kê, FAQ, cam kết lần đầu + hướng dẫn, lưu ảnh streak.
Extension máy tính (Chrome/Edge/Cốc Cốc/Brave): tính giờ lướt 4 MXH theo bình, khóa khi cạn, nhắc khi hết hạn mức, bỏ cuộc, dừng Lock-in khi mở MXH, mã duyệt 6 số để tắt chặn / gỡ.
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
| `extension/` | Extension Chrome MV3, JS thuần không build. `config.js` sinh bằng `node scripts/build-extension.mjs` (đọc `web/.env.local` hoặc biến môi trường). |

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
npx supabase functions serve  # (thư mục gốc) edge function ext-session (extension đăng nhập theo web) và gen-questions
```

- Đăng ký bằng email chạy ngay ở local (không cần xác nhận email).
- Đăng nhập Google: cần bật provider Google trong Supabase (Dashboard > Authentication > Providers) với Client ID / Secret của nhóm.

## Extension (local)

```sh
node scripts/build-extension.mjs   # tạo extension/config.js trỏ vào Supabase local + http://127.0.0.1:5173/
```

Mở `chrome://extensions`, bật Developer mode, "Load unpacked" chọn thư mục `extension/`, rồi đăng nhập trong popup. Bản cloud: trang `/extension` của web app có nút tải zip (workflow Pages build sẵn `pauz-extension.zip`).

## Kiểm tra

```sh
npx supabase test db          # 144 test pgTAP: điểm, giá đổi, điểm học, RLS, bình/bỏ cuộc, dừng phiên, mã duyệt, quyền xem avatar, câu AI, câu Toán tự gõ
node --test supabase/functions/gen-questions/lib.test.ts  # máy sinh đề: lọc câu, kiểm chứng, giá
node extension/sites.test.js  # blacklist (vùng nào bị tính / tự do)
cd web && npm run build && npm run lint
```

## Sửa bộ câu hỏi

1. Sửa `supabase/seed/questions.json` (mỗi câu: `topic`, `level` 1–4, `prompt`, `options`, `answer` là chỉ số từ 0, `review`).
2. `node scripts/build-seed.mjs` (script tự kiểm tra cấp, đáp án, phương án trùng).
3. `npx supabase db reset` ở local, hoặc chạy `supabase/seed.sql` trên dự án cloud.

### Câu hỏi do AI sinh (quyết định 70)

Edge function `gen-questions` sinh thêm câu khi chạy tay workflow `gen-questions.yml` ở tab Actions (lịch chạy mỗi đêm đang tắt: kho câu giữ cố định). Secrets trên Supabase: `DEEPSEEK_API_KEY`, `GEN_SECRET` (GitHub cũng cần secret `GEN_SECRET` giống hệt). Câu AI có `source = 'ai'`, `explain`, `sources`; xóa câu sai thẳng trong bảng `questions`. Chi phí: `select date_trunc('month', at), sum(cost_usd) from ai_usage group by 1`.

**Kho câu AI có sẵn khi dựng mới:** `supabase/seed_ai.sql` (nạp sau `seed.sql` khi `db reset` / `db push --include-seed`) chứa câu AI đã sinh và kiểm chứng, mỗi cặp (chủ đề, cấp) ít nhất 10 câu, nên các chủ đề Nhóm 3 và Toán lớp 5–12 hiện ngay. Sinh thêm ở local (`npx supabase functions serve --env-file <file có DEEPSEEK_API_KEY và GEN_SECRET>`, gọi `gen-questions`), rồi xuất lại: `docker exec -i supabase_db_Doom-Scroll-App psql -U postgres -Atq < scripts/export-ai-seed.sql > supabase/seed_ai.sql`.

Chủ đề **Toán lớp 5–12** (quyết định 71) dùng prompt riêng (`MATH_GEN_SYSTEM` trong `lib.ts`): trắc nghiệm và câu tự gõ số (`kind = 'short'`, đáp án ở `answer_text`), công thức LaTeX trong `$...$` (web vẽ bằng KaTeX), thời gian nghĩ `think_s`. Giám khảo Toán tự giải lại ở chế độ suy nghĩ thay vì tìm web.

## Đưa lên cloud (bản dùng thử)

Web được host trên GitHub Pages, backend là một project Supabase cloud.

1. **Supabase:** `npx supabase link --project-ref <ref>` rồi `npx supabase db push --include-seed` (chạy migration và nạp `supabase/seed.sql`). Trong Authentication: tắt "Confirm email" (giới hạn gửi mail của gói free rất thấp), đặt Site URL và Redirect URLs là link GitHub Pages.
2. **GitHub:** thêm 2 repository variables `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (Project Settings > API). Bật Pages với source "GitHub Actions".
3. Mỗi lần push vào `main`, workflow `.github/workflows/pages.yml` tự build `web/` với base `/<tên repo>/` và deploy.

Nút "Tiếp tục với Google" chỉ hiện khi build với `VITE_ENABLE_GOOGLE=true` (bản Pages hiện tắt vì project cloud chưa bật provider Google).

Chuyển giao app cho chủ sở hữu khác (chuyển tài khoản, đổi khóa): [docs/HANDOVER.md](docs/HANDOVER.md).

Build tay cho host khác: `VITE_BASE=/ npm run build` trong `web/`, host `web/dist` và cấu hình SPA fallback về `index.html`.

## Chưa có trong v1

- **Android** (chặn trong app, màn khóa đè, chống gỡ app). Extension máy tính đã có; Firefox/Safari chưa hỗ trợ.
- Mục tiêu mỗi lần lướt, ghép Buddy ẩn danh, thử thách nhóm hằng tuần + Weekly Wrap, khung viền, push (FCM).
- Nhập mức dùng nền (baseline) cho người chỉ dùng web.
