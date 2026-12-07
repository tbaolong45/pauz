# Trang Welcome của Pauz

Bản mô tả đã chốt với chủ dự án ngày 08/12/2026, sau một phiên refine ý tưởng.
Trang hiện tại: `web/src/pages/Welcome.tsx` (chữ PAUZ khổng lồ dừng bảng tin tự cuộn, slogan, 4 thẻ tính năng).
Đã triển khai trong `web/src/pages/Welcome.tsx` (bản cũ: git tag `welcome-v1`).

## Problem Statement

Làm sao để học sinh/sinh viên lần đầu vào Pauz, trong khoảng 15 giây, tự trải nghiệm vòng
"lướt → mất phút → bị chặn, hoặc tự dừng lại", rồi bấm "Bắt đầu miễn phí"?

## Recommended Direction

Màn đầu là một **bản demo sống**. Bảng tin giả tự cuộn phía sau. Ở giữa là chữ **PAUZ** khổng lồ,
và chữ đó là một cái nút. Mỗi bài trôi qua, một **bình thời gian** nhỏ cạn 1 phút; cạn hết thì bảng
tin bị phủ đúng **thẻ khóa** mà extension hiện trên Facebook. Bấm PAUZ trước lúc đó thì bảng tin và
bình cùng dừng; dòng trạng thái ghi nhận số phút đã giữ lại.

Slogan **"Pause the scroll, own your time"** chỉ dùng tiếng Anh, đóng vai thương hiệu. Phần giải thích
tiếng Việt nằm ở nhãn bình và dòng trạng thái.

Bên dưới: "Cách hoạt động" 3 bước, 4 thẻ tính năng đang có, một dải kêu gọi cuối trang, rồi footer.
Mọi thứ dùng lại token và component sẵn có để trang đồng bộ với phần còn lại của app.

Đối tượng chính: học sinh, sinh viên tự tìm đến. Thành công = khách bấm "Bắt đầu miễn phí".

## Cấu trúc trang (trên xuống)

1. **Thanh trên**: logo Pauz (`brand-mark`) bên trái · nút "Đăng nhập" (`.btn sm`) bên phải. Giữ nguyên.
2. **Hero**, cao 1 màn hình:
   - Nền: bảng tin giả 3 cột (2 cột trên điện thoại) tự cuộn, mờ, `aria-hidden`. Giữ nguyên.
   - Khối nội dung đặt trên một lớp nền kem đặc (`--bg`, khoảng 90%) bo `--radius`, để chữ luôn đủ
     tương phản trên bảng tin.
   - **PAUZ**: 4 chữ cái 4 màu (violet, yellow, mint, pink), viền ink, đổ bóng cứng. Là
     `<button aria-pressed>`. Khi đang cuộn, dưới chữ có chip nhịp nhẹ "Bấm vào Pauz để dừng";
     chip biến mất sau lần bấm đầu tiên.
   - **Slogan** (Baloo 2): "Pause the scroll, own your time"; "own your time" dùng `<mark>` vàng như
     hiện tại.
   - **Bình thời gian**: component `<Bar>` dùng chung với Trang chủ, rộng khoảng 360px, nhãn bằng số
     "Còn N phút lướt". Màu sky, chuyển sang red khi còn dưới 1/3 (cùng quy tắc với thanh giờ trong
     Mini training).
     - Bình demo bắt đầu ở **10 phút**, cứ khoảng **1,5 giây** một bài trôi qua và trừ 1 phút, nên
       cạn trong khoảng **15 giây**.
   - **Dòng trạng thái** (`aria-live="polite"`) chỉ đổi chữ khi đổi trạng thái, không đổi mỗi giây, để
     trình đọc màn hình không đọc liên tục; số phút còn lại nằm ở nhãn bình:
     - đang cuộn: "Mỗi bài trôi qua tốn 1 phút lướt."
     - đã dừng: "Đã dừng. Bạn giữ lại M phút cho việc quan trọng." (lúc này mới tô vàng "own your time")
     - cạn bình: khung bình đổi thành thẻ khóa giống extension, tiêu đề "Bình thời gian đã cạn" (cùng
       chữ với `extension/content.js`), kèm nút "Thử lại" để demo chạy lại từ đầu.
   - 2 nút: **Bắt đầu miễn phí** (`.btn primary`) · **Tôi đã có tài khoản** (`.btn`).
3. **Cách hoạt động**: 3 thẻ ngang (xếp dọc trên điện thoại), số bước trong ô vuông viền ink giống
   trang Extension:
   1. **Cài Pauz**: extension chặn Newsfeed, Reels, Shorts, TikTok; tin nhắn vẫn dùng bình thường.
   2. **Lướt là tốn phút trong bình**: bình chứa tối đa 45 phút (dung tích, không phải số phút có sẵn
      mỗi ngày; quyết định 13), dùng chung mọi thiết bị; cạn bình là tạm khóa.
   3. **Muốn thêm phút? Tự kiếm**: chơi Mini training hoặc Lock-in học, đổi điểm lấy phút.
4. **4 thẻ tính năng** (giữ nguyên): Bình thời gian · Kiếm phút bằng não · Nhóm bạn đồng hành ·
   Extension máy tính.
5. **Dải kêu gọi cuối trang**: một `.card tint-violet` ngắn, nhắc lại slogan và nút
   "Bắt đầu miễn phí", để người đọc hết trang không phải cuộn ngược lên.
6. **Footer**: Câu hỏi thường gặp · Chính sách quyền riêng tư. Giữ nguyên.

## Đồng bộ UI và khả năng tiếp cận

- Chỉ dùng token sẵn có trong `web/src/index.css` (`--bg`, `--ink`, `--violet`, `--sky`, `--mint`,
  `--pink`, `--yellow`, `--red`, `--line`, `--shadow`, `--radius`) và hai font Baloo 2 / Be Vietnam Pro.
  Không thêm màu, font hay kiểu bóng mới.
- Component dùng lại: `.card tint-*`, `.btn` / `.btn primary`, `.chip`, `<Bar>`, thẻ khóa của extension.
- `prefers-reduced-motion`: bảng tin đứng yên, bình đầy và không tự cạn; dòng trạng thái ghi
  "Bấm vào Pauz để xem điều gì xảy ra"; bấm vào thì bình cạn từng nấc, không chạy hoạt ảnh.
- Không truyền tải thông tin chỉ bằng màu: bình luôn có số phút; trạng thái luôn có chữ.
- Bàn phím: thứ tự Tab là Đăng nhập → PAUZ → Bắt đầu miễn phí → Tôi đã có tài khoản; vòng focus rõ
  trên mọi nút. Vùng bấm tối thiểu 44×44px.
- Đạt các kiểm tra bố cục đang dùng: không tràn ngang ở 320/390/1280px, chip ngắn không xuống dòng,
  các khối không chồng nhau, không lỗi JavaScript. Chụp màn hình cả 3 khổ để duyệt.

## Key Assumptions to Validate

- [ ] Người xem hiểu bình = thời gian lướt mà không cần giải thích. Kiểm chứng: hỏi 3–5 học sinh
      "đây là gì?" sau 10 giây xem trang.
- [ ] Phần lớn khách thấy được màn khóa. Kiểm chứng: đếm ẩn danh số lần demo chạy tới màn khóa
      (khi có analytics).
- [ ] Chip "Bấm vào Pauz để dừng" đủ rõ. Kiểm chứng: tỉ lệ khách bấm chữ PAUZ.

## MVP Scope

Có: bình và màn khóa trong hero, lớp nền đọc rõ, chip gợi ý, mục "Cách hoạt động" 3 bước, dải kêu gọi
cuối trang, chế độ giảm chuyển động, test bố cục và screenshot ở 3 khổ màn hình.

Không có: mọi thứ trong danh sách dưới.

## Not Doing (and Why)

- **Dòng phụ tiếng Việt dưới slogan**: chủ dự án chọn slogan chỉ tiếng Anh; nhãn bình và dòng trạng
  thái đã gánh phần giải thích.
- **Chơi thử Mini training không cần tài khoản**: cần thêm logic chơi cho khách; để sau khi đo được
  trang hiện tại có giữ chân người xem hay không.
- **Mục riêng cho phụ huynh, giáo viên**: đối tượng chính là học sinh; người lớn đã có FAQ.
- **Video hoặc ảnh chụp extension**: nặng, nhanh lỗi thời; demo sống truyền tải tốt hơn.
- **Analytics**: chưa có hạ tầng; ghi lại thành giả định cần kiểm chứng.

## Open Questions

- Thẻ khóa trong demo được vẽ lại bằng React (hai bên không dùng chung build, quyết định 65): đổi chữ
  trên màn khóa của extension thì đổi cả ở đây.
