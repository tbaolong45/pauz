# Nhật ký quyết định – v1 (06/12/2026)

Trạng thái: **đề xuất, chờ duyệt**. Mỗi dòng gồm **câu hỏi** (điểm chưa rõ trong tài liệu) và **quyết định tạm thời**. Muốn đổi mục nào, chỉ cần báo số thứ tự kèm lựa chọn mới.

Tiến độ (06/12/2026): **web app v1 đã làm xong** theo các quyết định dưới đây. Cách chạy và danh sách phần chưa làm: [README](../README.md).
Cập nhật (07/12/2026): làm theo feedback người dùng (cam kết + xin quyền lần đầu, hướng dẫn, lưu ảnh streak, **extension máy tính**). Mục đổi so với bản đầu: 31, 51 và phần **O** cuối file.

Nguồn: doc chính (tab FINAL, Nội dung dự án, Phần 4), doc "Phần 3 – Cơ chế tính điểm", doc "Phân loại bộ câu hỏi".
**Quy tắc ưu tiên:** khi các tài liệu mâu thuẫn, **tab FINAL thắng**. Chỗ nào FINAL không nói thì dùng Phần 3.

Thiết kế UI: https://claude.ai/artifact/AGbwLQctBAXtpk4vQJsvU1

---

## A. Phạm vi & nền tảng

| # | Câu hỏi | Quyết định |
|---|---|---|
| 1 | Mục tiêu là sản phẩm chạy thật để test 7 ngày với người dùng, hay chỉ cần prototype/demo cho môn học? Deadline khi nào? | Làm **MVP chạy thật** để test 7 ngày (khớp khảo sát pre/post). Deadline: **cần nhóm xác nhận**. |
| 2 | Claude phụ trách những phần nào? Nhóm còn ai code không? | Claude làm toàn bộ: web app, extension, Android, backend. |
| 3 | Nếu không kịp làm hết thì ưu tiên phần nào trước? | **(1) Backend + web app** (mini-game, bình thời gian, nhóm, study room, thống kê) → **(2) extension** (chặn web, đồng bộ bình) → **(3) Android** (chặn app). |
| 4 | Có ràng buộc gì về công nghệ không? | **Một bộ UI duy nhất bằng React + TypeScript (Vite)**, dùng chung cho web app, popup extension và Android (vỏ Capacitor). Phần chặn trên Android là plugin Kotlin native (AccessibilityService, UsageStatsManager, DeviceAdmin). Backend: xem mục **M**. |
| 5 | Phát hành app Android qua Google Play hay file APK? | **File APK** cho đợt test. Google Play kiểm duyệt gắt các app dùng Accessibility. |
| 6 | Đăng nhập bằng gì: Google, số điện thoại hay email? | **Google** và **email + mật khẩu**. |
| 7 | Chỉ có tiếng Việt? Có hỗ trợ iPhone không? | Chỉ tiếng Việt. **Không hỗ trợ iOS.** Người dùng iPhone vẫn dùng được web app + extension trên PC, nhưng điện thoại không bị chặn app. |
| 8 | "Web App" khác extension thế nào? Web app có mini-game, thống kê, Study Room không? | **Web app** có đủ tính năng trừ phần chặn (mini-game, study room, nhóm, thống kê, hồ sơ). **Extension** lo chặn/ẩn nội dung web, popup bình thời gian, đổi điểm, hẹn giờ Lock-in. |
| 9 | Khi các tài liệu mâu thuẫn, tab FINAL hay doc Phần 3 là chuẩn? | **Tab FINAL** là chuẩn. Phần 3 chỉ bổ sung chỗ FINAL không nói. |

## B. Mâu thuẫn giữa các tài liệu

| # | Câu hỏi | Quyết định |
|---|---|---|
| 10 | Điểm khi học: FINAL ghi 5đ/phút + thưởng + ×1.1 khi học nhóm, Phần 3 ghi 20đ/phút. Dùng bản nào? | Theo **FINAL**: 5đ/phút + thưởng hoàn thành (+0/+25/+50/+75) × 1.1 khi học nhóm. Hệ quả: 25 phút học = 150đ ≈ 2,5 phút lướt. Mốc streak 300đ = 2 phiên 25 phút. |
| 11 | Phần 3 có 4 mức điểm gốc (5/10/15/20), nhưng bộ câu hỏi chia 5 cấp. Ghép thế nào? | Cấp 1 = 5đ (Dễ), cấp 2 = 10đ (Trung bình), cấp 3 = 15đ (Khó), cấp 4 = 20đ (Rất khó), khớp đúng 4 mức của Phần 3. **Bỏ hẳn câu hỏi cấp 5** (quyết định của nhóm, 06/12/2026), không đưa vào app. |
| 12 | Ví dụ trong Phần 3 tính câu khó = 20đ, nhưng bảng ghi Khó = 15đ. Đâu là đúng? | Theo bảng: **Khó = 15đ**. Ví dụ trong Phần 3 cần sửa lại. |
| 13 | Mốc 45 phút là "mỗi lần lướt" hay "dung tích bình"? Có áp dụng giới hạn 90 phút/ngày không? | **45 phút = dung tích bình** (tối đa có sẵn cùng lúc). **Hạn mức lướt mỗi ngày** do người dùng chọn lúc onboarding: mặc định 45 phút, tối đa 90 phút. |
| 14 | Hạn mức riêng từng app (khảo sát đầu vào) liên quan thế nào với bình chung? Lúc nào hiện mini-game, lúc nào hiện bỏ cuộc? | Một bình, **dùng chung cho mọi app và mọi thiết bị**. **Bình cạn** → mời chơi mini-game/học để nạp. **Chạm hạn mức ngày** (tổng hoặc riêng một app) → hiện lại Daily Tasks + so sánh với bạn bè → nút bỏ cuộc. |
| 15 | Người dùng nhập mục tiêu mỗi lần mở MXH, hay chỉ ghi Daily Tasks lần đầu trong ngày? | **Cả hai**: Daily Tasks một lần, lần đầu mở MXH trong ngày; mỗi lần lướt nhập nhanh một dòng mục tiêu (có gợi ý chọn nhanh). |

## C. Bình thời gian & quy đổi

| # | Câu hỏi | Quyết định |
|---|---|---|
| 16 | Điểm tự động đổi ra phút hay người dùng tự bấm "Đổi"? Có ví điểm riêng không? | Điểm vào **ví**. Người dùng **tự bấm "Đổi"** (5/10/20 phút…) để mỗi lần đổi là một quyết định có ý thức. |
| 17 | Giá bậc thang (60/80/100đ/phút) tính theo mức đang có trong bình hay theo tổng phút đã đổi trong ngày? | Theo **tổng số phút đã đổi trong ngày**. Như vậy không lách được bằng cách nạp ít rồi dùng ngay để luôn trả giá 60. |
| 18 | Bình đầy thì ngừng cộng điểm, vậy điểm streak và bảng xếp hạng có vẫn tính không? | Điểm **luôn tính** cho streak và bảng xếp hạng; bình đầy chỉ là không đổi thêm phút được. *(Khác Phần 3.)* Ví điểm và bình về 0 lúc 00:00. |
| 19 | Thời gian lướt được tính như thế nào? | Theo giây thực: chỉ khi vùng bị chặn đang hiện trên màn hình (Android), hoặc khi tab đang active và cửa sổ đang được chọn (PC). |
| 20 | Bình cạn giữa lúc đang xem video thì khóa ngay hay cho thêm chút thời gian? | Đếm ngược **10 giây** rồi mới khóa. |

## D. Bỏ cuộc

| # | Câu hỏi | Quyết định |
|---|---|---|
| 21 | Bỏ cuộc thì được lướt thêm bao lâu? Giới hạn mấy lần/ngày? Bỏ cuộc được lúc nào? | Nút bỏ cuộc có ở mọi màn hình khóa. Mỗi lần mở được **10 phút**, tối đa **3 lần/ngày**. |
| 22 | "Vài câu kiểm tra nhận thức" là gì: mấy câu, có cần trả lời đúng không? | **2 câu tự nhìn lại** (không chấm đúng/sai) + gõ lý do **≥ 15 ký tự**. |
| 23 | Người dùng một mình hoặc ghép Buddy ẩn danh thì lý do bỏ cuộc đăng ở đâu? | Có nhóm: đăng vào bảng tin nhóm. Buddy: đăng cho Buddy, hiện bằng biệt danh. Một mình: chỉ lưu vào nhật ký cá nhân, dùng để nhắc ở các lần bỏ cuộc sau. |
| 24 | Bỏ cuộc có mất streak không? | **Không trừ điểm, không mất streak** (theo Phần 3). |

## E. Chặn nội dung

| # | Câu hỏi | Quyết định |
|---|---|---|
| 25 | Chặn từng vùng trong app Android (chặn Newsfeed nhưng giữ Groups…) dễ hỏng khi app cập nhật. Có chấp nhận mức "làm tốt nhất có thể" không? Dự phòng thế nào? | Chấp nhận **làm tốt nhất có thể**. Khi không nhận diện được vùng thì **chặn cả app** và gợi ý dùng bản web. |
| 26 | Những vùng tài liệu chưa nhắc tới (Home feed/Stories Instagram, Stories/Marketplace Facebook, tìm kiếm YouTube) thì xử lý sao? | **Instagram:** chặn Home feed, Reels, Explore, Stories; DM tự do. **Facebook:** chặn Newsfeed, Reels, Watch, Stories; Messenger, Groups, Marketplace tự do. **YouTube:** chặn Home feed và Shorts; tìm kiếm, kênh đăng ký, link trực tiếp, playlist tự do. |
| 27 | Danh sách nền tảng cố định 4 cái hay người dùng tự thêm được? | MVP cố định 4 nền tảng: TikTok, Facebook, Instagram, YouTube. |
| 28 | Có chặn khi vào các trang này bằng trình duyệt trên điện thoại không? | Có, chặn trong Chrome Android ở mức làm tốt nhất có thể. |

## F. Chống gỡ app

| # | Câu hỏi | Quyết định |
|---|---|---|
| 29 | Android không chặn gỡ app tuyệt đối được (safe mode, ADB). Có chấp nhận đây chỉ là rào cản tâm lý không? | Chấp nhận là **rào cản tâm lý**. |
| 30 | Một thành viên cấp OTP là đủ? Nếu đang dùng một mình hoặc bạn bè không phản hồi thì có lối thoát không? | **Một thành viên bất kỳ** cấp OTP 6 số là đủ. **Lối thoát:** chờ 24 giờ thì app tự mở khóa và báo cho cả nhóm. Đang dùng một mình thì chỉ cần chờ 24 giờ. |
| 31 | OTP có hiệu lực bao lâu? Có cho tạm tắt chế độ bảo vệ (ví dụ mùa thi) không? | OTP hiệu lực 10 phút, nhập sai tối đa 5 lần. **Đổi 07/12:** feedback yêu cầu mã 6 số cho cả *gỡ* lẫn *tắt chặn*, nên extension có thêm "Tắt chặn tạm thời" (cùng luồng mã duyệt / chờ 24 giờ), **tự bật lại sau 24 giờ**. Chỉ khi được duyệt đúng việc *gỡ* thì báo gỡ mới ghi "đã được nhóm duyệt". Cấp mã lần hai trả lại mã còn hạn; tối đa 3 yêu cầu mỗi giờ. Bật lại chặn thì tự do, không cần mã; đăng nhập lại extension cũng bật lại chặn. |

## G. Nhóm & Buddy

| # | Câu hỏi | Quyết định |
|---|---|---|
| 32 | Nhóm tối đa bao nhiêu người? Một người ở được nhiều nhóm không? Rời/đổi nhóm được không? | Tối đa **8 người**. Mỗi người **1 nhóm** (Buddy = nhóm 2 người). Rời nhóm được bất cứ lúc nào. |
| 33 | Buddy ẩn danh thấy gì về nhau? Có nhắn tin được không? Có cần chức năng báo cáo/chặn? | Thấy **biệt danh ngẫu nhiên + avatar**, nhắn tin được, có nút báo cáo/chặn. |
| 34 | Hết 7 ngày, nếu chỉ một người muốn tiếp tục thì sao? Hàng đợi không còn ai thì sao? | **Cả hai vào lại hàng đợi.** Hàng đợi trống thì ở chế độ một mình, mỗi ngày nhắc mời bạn một lần. |
| 35 | Tab Nhóm "dạng chat" là nhắn tin tự do, hay chỉ bảng tin sự kiện hệ thống + thả cảm xúc? | **Chat tự do**, xen kẽ thẻ hệ thống (bỏ cuộc, mời học, xin OTP, thử thách), có thả cảm xúc. |
| 36 | Người đã có nhóm bạn có được ghép Buddy cùng lúc không? | Không, chỉ một trong hai. |

## H. Streak, Top 1, phần thưởng

| # | Câu hỏi | Quyết định |
|---|---|---|
| 37 | Streak nhóm có mất khi một người không đạt không? Restore áp dụng cho streak cá nhân, nhóm hay cả hai? Tự động hay bấm tay? | Streak nhóm mất nếu một người không đạt. Restore (4 lượt/tháng/người) **bấm tay**, trong 24 giờ sau ngày lỡ. Restore cứu cả streak cá nhân lẫn phần đóng góp của người đó cho streak nhóm. |
| 38 | Thưởng +10% Buddy cộng vào điểm tuần hay cả bình thời gian? Áp dụng cho Buddy hay cả nhóm bạn? | Chỉ cộng **điểm tuần/bảng xếp hạng**, không cộng vào bình. Chỉ áp dụng cho cặp Buddy (theo FINAL). |
| 39 | Hệ số ×1.2 của Top 1 có áp dụng khi đổi ra phút lướt không? (Nếu có thì người giỏi lại được lướt nhiều hơn.) | **Chỉ tính cho bảng xếp hạng**, không áp dụng khi đổi phút. |
| 40 | Thử thách nhóm gồm những gì? Hoàn thành được thưởng gì? Tuần tính từ ngày nào? Weekly Wrap chạy lúc nào? | 5 mẫu: giảm 5% thời gian video ngắn; 7 phiên Lock-in; không dùng MXH 20 phút trước ngủ; 0 lần bỏ cuộc; 2.100 điểm/người. Hoàn thành được **huy hiệu nhóm**. Tuần tính **thứ 2 → chủ nhật (giờ VN)**; Weekly Wrap chạy 00:05 thứ 2. Cặp Buddy cũng có Top 1. |
| 41 | "Pet của nhóm" có trong tab Nội dung dự án nhưng không có trong FINAL. Có làm không? | **Bỏ.** |
| 42 | Share card, khung viền, mã giảm giá 5% vật phẩm: app có bán vật phẩm không? Bản đầu có làm không? | MVP làm: huy hiệu, Share Card, khung viền. Mã giảm giá chỉ hiện dạng mã tĩnh. **Không** làm cửa hàng trong app. |

## I. Mini-game & bộ câu hỏi

| # | Câu hỏi | Quyết định |
|---|---|---|
| 43 | Một lượt chơi bao nhiêu câu? Người chơi chọn chủ đề hay app chọn ngẫu nhiên? | **10 câu/lượt.** Chọn một chủ đề trong các chủ đề quan tâm, hoặc "Ngẫu nhiên". |
| 44 | Mỗi chủ đề chỉ 20–30 câu, sẽ hết rất nhanh. Có lặp lại câu cũ không? Có dùng AI sinh câu hỏi không? | Toán **sinh tự động bằng code**. Chủ đề khác dùng bộ câu cố định, cho lặp lại nhưng ưu tiên câu chưa gặp. **Không gọi AI khi đang chạy** trong MVP; câu AI sinh sẵn (có người duyệt) để làm sau. **Đổi 07/12:** xem quyết định 70 (AI sinh nền, không chờ người duyệt). |
| 45 | Nhóm 3 (Đọc hiểu) nhắc "đoạn văn" nhưng tài liệu không có đoạn văn. Đoạn văn ở đâu? | **Tạm bỏ Nhóm 3 khỏi MVP** cho tới khi nhóm gửi đoạn văn và phương án sai mới. |
| 46 | Bộ câu hỏi có lỗi: Nhóm 3 khóa đáp án theo một khuôn, phương án sai dùng lại; Nhóm 1 chưa có đáp án; vài câu có 2 đáp án đúng; Ẩm thực câu 17 sai phương án. Ai sửa? | Xáo thứ tự phương án mỗi lần hiện câu. Claude sửa các lỗi rõ ràng và **viết đáp án nháp cho Nhóm 1**. Mọi chỗ sửa đều **đánh dấu để nhóm duyệt lại**. |
| 47 | "Tay nhanh hơn não" làm thành game tương tác thật hay giữ dạng trắc nghiệm chữ? | Hiển thị **màu thật** (Stroop, Flanker). Go/No-go làm hai nút "Bấm" / "Không bấm". |
| 48 | Danh sách nhảy từ chủ đề A, B, C sang F. Chủ đề D và E bị thiếu hay đã bỏ? | Coi như không có D và E. |
| 49 | Toán cấp 1–4 sinh bằng code, còn cấp 5 thì sao? | **Không có cấp 5**: bỏ toàn bộ câu cấp 5 ở mọi chủ đề (quyết định của nhóm). Toán chỉ sinh câu cấp 1–4. |
| — | Bản xuất từ Drive làm mất ký hiệu toán ("8×7" thành "87"). Bản gốc có đúng không? | Khi nhập dữ liệu sẽ lấy theo bản gốc trên Google Docs. |

## J. Study session

| # | Câu hỏi | Quyết định |
|---|---|---|
| 50 | Khi đang học trên điện thoại thì khóa cả máy hay chỉ khóa MXH? Rời phiên xử lý thế nào? | Chỉ khóa 4 nền tảng MXH (app khác dùng bình thường), hiện đồng hồ toàn màn hình. Mở app bị chặn là **phiên bị hủy**, tính điểm theo quy tắc dừng sớm. |
| 51 | Trên PC, mở tab bị chặn giữa phiên thì hủy phiên, trừ phút hay cảnh báo? | **Đổi 07/12 theo feedback:** mở trang trong blacklist là **cảnh báo ngay**, ở lại quá **5 giây** thì kết thúc phiên (tính điểm như dừng sớm, lưu lý do, báo vào phòng học nếu học nhóm). Chuyển sang tab khác thì đồng hồ 5 giây tạm dừng. |
| 52 | Hệ số ×1.1 học nhóm cần điều kiện gì? Phòng tối đa bao nhiêu người? Có chat/voice/video không? | Cùng phòng, thời gian phiên trùng ≥ 80%, đều hoàn thành. Phòng tối đa 10 người, chỉ chat chữ. |
| 53 | Mốc 5 tiếng/ngày chỉ là khuyến nghị hay quá mốc thì ngừng tính điểm? | Chỉ tính điểm học trong **5 giờ đầu mỗi ngày**; quá mốc vẫn học được nhưng không cộng điểm. |

## K. Khác

| # | Câu hỏi | Quyết định |
|---|---|---|
| 54 | Mức dùng nền lấy từ đâu: app tự đọc hay người dùng tự nhập? | Android tự đọc 7 ngày gần nhất từ UsageStats; người chỉ dùng web thì tự nhập. |
| 55 | "Hỗ trợ giải đáp thắc mắc" là FAQ hay chatbot? | **Trang FAQ tĩnh.** |
| 56 | Người dùng dưới 18 tuổi có cần phụ huynh đồng ý không? Có cho ẩn lý do bỏ cuộc không? | Dưới 16 tuổi: hiện thông báo cần phụ huynh đồng ý (ô tick). Chỉ thu dữ liệu tối thiểu. Lý do bỏ cuộc chỉ hiện trong nhóm. |
| 57 | Push notification có nằm trong bản đầu không? | Có (FCM): xin OTP, mời vào học, thả cảm xúc, cảnh báo giờ thứ 66 khi dùng một mình. |
| 58 | Giao diện đã có Figma/mockup chưa? Chờ thiết kế hay tự dựng? | Claude dựng theo đề xuất thiết kế ở link trên; Bảo Linh duyệt. |

---

## L. Thiết kế UI (tóm tắt)

- **Phong cách:** "Soft Neo-Brutal": thẻ trắng viền 2px màu #1E1B3A, bóng đổ lệch đặc màu, bo góc 20px, nút cao ≥ 48px.
- **Màu (mọi cặp chữ/nền đều đạt WCAG AA):**
  - Tím #6C47FF: thương hiệu, CTA, mini-game
  - Xanh #38BDF8: bình thời gian
  - Bạc hà #2DD4A0: học
  - Hồng #FF5FA2: nhóm
  - Cam #FF8A1F: streak
  - Vàng #FFD23F: điểm
  - Đỏ #E11D48: khóa, bỏ cuộc
  - Nền chung: chữ #1E1B3A, chữ phụ #5B5876, nền kem #FFF8EC
- **Font:** Baloo 2 (tiêu đề, con số) + Be Vietnam Pro (nội dung). Cả hai đủ dấu tiếng Việt.
- **Icon:** Lucide; không dùng emoji làm icon.
- **Chế độ tối:** để sau MVP.
- **Tên app:** Pauz (nhóm chốt 06/12/2026).

## M. Backend – các phương án

| | A. Supabase (đề xuất) | B. Firebase | C. Tự viết Node.js + PostgreSQL | D. PocketBase |
|---|---|---|---|---|
| **Là gì** | Postgres + Auth + Realtime + Edge Functions + pg_cron, dịch vụ có sẵn | Firestore (NoSQL) + Auth + Cloud Functions + FCM | API NestJS/Fastify + Postgres + Redis + Socket.IO, tự triển khai | Một file Go duy nhất: SQLite + Auth + Realtime + trang quản trị |
| **Ưu** | Ra MVP nhanh nhất. SQL hợp với xếp hạng, streak, thống kê. Có sẵn realtime cho Study Room/chat. pg_cron cho reset 00:00, Weekly Wrap, ghép Buddy. RLS bảo mật theo từng dòng. Có gói miễn phí. Mã nguồn mở, tự host được. | Tích hợp Android/push tốt nhất. Đồng bộ offline sẵn. Cộng đồng lớn. | Toàn quyền kiểm soát. Logic ở một nơi, dễ viết test cho phần tính điểm. Không phụ thuộc nhà cung cấp. | Rất đơn giản, rẻ (VPS 5$). Có trang quản trị để nhập câu hỏi. |
| **Nhược** | Logic bị chia giữa SQL và Edge Functions (Deno). Gói miễn phí tự tạm dừng sau 7 ngày không có truy cập; giới hạn ~200 kết nối realtime cùng lúc. Vẫn cần FCM cho push. | NoSQL khó làm xếp hạng/thống kê. Hàm chạy theo lịch cần gói trả phí (gắn thẻ). Chi phí khó đoán. Phụ thuộc chặt vào Google. | Nhiều việc nhất (auth, websocket, cron, triển khai, giám sát). Tốn công vận hành. Ra MVP chậm nhất. | Một server, SQLite, khó mở rộng. Hệ sinh thái nhỏ. Tự lo backup. |
| **Hợp khi** | MVP + test 7–30 ngày, sau đó có thể mở rộng | Ưu tiên mobile, dữ liệu ít quan hệ | Có đội backend, sản phẩm dài hạn | Demo nhỏ, ít người dùng |

**Đã chọn (06/12/2026): A (Supabase).** Mọi thao tác cộng điểm, đổi phút và xác nhận phiên học đều do server quyết định (Postgres function / Edge Function), client không tự ghi điểm, để chống gian lận.

## N. Client (web app / extension / Android) – các phương án

**Đã chọn (06/12/2026): 1 (React + Capacitor).**

| | 1. React + Capacitor (đề xuất) | 2. React web + Android Kotlin native | 3. Flutter | 4. React Native (Expo) |
|---|---|---|---|---|
| **Là gì** | Một bộ UI React + TypeScript cho web app, popup extension và Android (vỏ Capacitor); phần chặn là plugin Kotlin | Web app + extension bằng React; app Android viết riêng bằng Kotlin + Jetpack Compose | Flutter cho Android + web; extension viết riêng bằng React/JS | React Native cho Android, chia sẻ logic TypeScript với web; extension viết riêng |
| **Ưu** | Giao diện chỉ viết **một lần**, nhanh nhất. Web app, extension và app nhìn giống hệt nhau. Logic tính điểm dùng chung. | App Android mượt nhất, toàn quyền dùng API hệ thống. Dễ đưa lên Google Play về sau. | Một codebase cho Android + web, hiệu năng app tốt. | UI Android là native thật, chia sẻ được logic TS với web. |
| **Nhược** | UI chạy trong WebView, kém mượt hơn native một chút. Màn hình khóa đè lên app khác vẫn phải viết bằng Kotlin. | **Viết giao diện hai lần** (React + Compose), tốn gấp đôi công cho phần UI, dễ lệch nhau. | Flutter web tải nặng, chậm. Extension không dùng được Flutter nên phải viết riêng. Vẫn cần Kotlin cho phần chặn. | react-native-web hạn chế, web thực tế phải viết riêng. Module chặn cần custom dev build. Extension viết riêng. |
| **Hợp khi** | Một người làm, cần ra MVP nhanh, ưu tiên web | Có người chuyên Android, ưu tiên trải nghiệm trên điện thoại | Đội đã quen Flutter, ít cần web | Đội đã quen React Native, ưu tiên mobile |

## O. Theo feedback người dùng (07/12/2026)

| # | Câu hỏi | Quyết định |
|---|---|---|
| 60 | Cam kết lúc đăng nhập lần đầu làm thế nào cho có sức nặng? | 4 lời hứa phải tích đủ, rồi **giữ nút 1,5 giây** để ký. Lưu `profiles.committed_at`; tài khoản cũ chưa ký sẽ được hỏi một lần. |
| 61 | Xin quyền hạn chế ra sao? | Màn "Quyền Pauz cần" liệt kê từng quyền với *Dùng để* / *Không bao giờ*: extension (chỉ đọc địa chỉ 4 trang), thông báo (tùy chọn), Android (bản sau). Không quyền nào bắt buộc để dùng web. |
| 62 | Hướng dẫn cho người mới? | Tour 6 thẻ hiện một lần sau khi ký cam kết (`profiles.tour_done`), mở lại được bằng nút "Hướng dẫn" ở thanh bên. |
| 63 | Lưu streak về thư viện ảnh thế nào trên web? | Vẽ thẻ PNG 1080×1350 bằng canvas. Máy hỗ trợ Web Share có file (điện thoại) thì nút "Chia sẻ / Lưu vào Ảnh"; còn lại tải file PNG. |
| 64 | Bộ câu hỏi tự sinh theo cấp (feedback A3)? | **Không làm** theo yêu cầu của chủ dự án: giữ bộ câu hỏi hiện có. **Đổi 07/12:** chủ dự án duyệt sinh thêm bằng DeepSeek (quyết định 70); câu trong bộ đề gốc vẫn không sửa. |
| 65 | Popup extension viết bằng gì? | **JS thuần, không build** (không dùng lại React như phương án N) để extension nhẹ, nạp unpacked được ngay và dễ kiểm tra. Mọi luật vẫn nằm ở server (RPC `tick_scroll`, `give_up`, `stop_study_violation`, `request_unlock`, `issue_unlock_code`, `redeem_unlock`, `report_uninstall`). |
| 66 | Extension đăng nhập thế nào? | Phiên riêng, không dùng chung token với web để tránh xung đột refresh token. **Đổi 07/12:** extension **tự đăng nhập theo tài khoản đang dùng trên web**: web gọi edge function `ext-session` (cấp `token_hash` dùng một lần), extension đổi lấy phiên mới của chính nó. Email + mật khẩu trong popup vẫn còn làm phương án dự phòng. Đang bật chặn thì **không cho đăng xuất và không tự đổi sang tài khoản khác** (cả hai = lách chặn); web báo điều này ở trang Extension. |
| 67 | Chrome không cho chặn gỡ / tắt extension. Xử lý sao? | Giống quyết định 29: **rào cản tâm lý**. Gỡ extension sẽ mở trang Pauz báo cho nhóm, ghi rõ đã được duyệt hay chưa. Tắt extension trong chrome://extensions thì không phát hiện được. |
| 68 | Bình cạn hoặc hết hạn mức trên máy tính hiển thị gì? | Bình cạn giữa lúc xem: banner 10 giây rồi khóa (quyết định 20); vào trang khi đã cạn: khóa ngay. Màn khóa: Mini training / Lock-in / Đổi điểm / Bỏ cuộc. Hết hạn mức ngày: nhắc Việc hôm nay + so sánh với nhóm + Bỏ cuộc. |
| 69 | Avatar: chỉ chọn màu hay được đặt hình / tải ảnh (FINAL 2.1 bước 2, tab Profile)? | Cả hai: **22 hình có sẵn** (`profiles.avatar_icon`, null = chữ cái đầu) trên 6 màu nền, và **ảnh tải lên** (cắt vuông 256px, webp, ≤ 1 MB, bucket `avatars` riêng tư). Ảnh **chỉ bạn cùng nhóm xem được** (RLS Storage qua `private.same_group`); người chỉ cùng phòng học và buddy ẩn danh (quyết định 33) thấy hình có sẵn. *(Chủ dự án chọn 07/12/2026.)* |
| 70 | Sinh thêm câu hỏi bằng AI thế nào cho đúng, rẻ và không làm chậm trang? | **DeepSeek `deepseek-flash` chạy nền** lúc 01:00 giờ VN (giờ thấp điểm, giá một nửa) qua edge function `gen-questions`, gọi bởi `.github/workflows/gen-questions.yml`; lúc chơi vẫn lấy câu từ database. *(Cập nhật 07/12/2026: tạm tắt lịch chạy mỗi đêm, kho câu giữ cố định; chỉ sinh khi chạy tay workflow.)* Mỗi lô 8 câu cho cặp (chủ đề, cấp) thiếu nhất, phần hướng dẫn cố định đặt đầu prompt để được cache. **Kiểm tra chéo:** lượt thứ hai có **tìm web**, tự giải lại khi không biết đáp án (lựa chọn đã xáo); chỉ giữ câu khớp đáp án, lượt nào không tìm web thì bỏ cả lô; nguồn chỉ lưu khi có trong kết quả tìm thật. Server loại câu trùng / gần trùng (pg_trgm). Câu qua kiểm tra **ra ngay** với nhãn **"AI sinh"**; nhóm xóa câu sai trong bảng `questions` (`source = 'ai'`). Chủ đề ngoại ngữ: ngữ liệu bằng ngoại ngữ, yêu cầu bằng tiếng Việt. **Thời gian theo câu** 15–90 giây (độ dài chữ / 16 ký tự mỗi giây + 2 giây × cấp + 3), thưởng tốc độ ×1.5 / ×1.2 trong 1/3 / 2/3 thời gian (câu 15 giây giữ đúng luật 5 / 10 giây cũ). Trả lời sai hoặc hết giờ thì **hiện giải thích** và chờ bấm "Câu tiếp". Thêm 5 chủ đề **Nhóm 3 (Khám phá)**, chỉ hiện khi đủ 10 câu. **Trần 5 USD/tháng** (bảng `ai_usage`, tính theo token thật); ~0,5 USD cho 1.000 câu. |
| 71 | Thêm câu Toán theo chương trình lớp 5–12, kể cả câu tự gõ đáp án (kiểu dailyintegral)? | Chủ đề riêng **"Toán lớp 5–12"** (`toan-5-12`, kind `bank`), "Thích toán" giữ dạng tính nhẩm tự sinh. Cấp theo lớp: Dễ = lớp 5–6, Trung bình = 7–9, Khó = 10–11, Rất khó = 12 / ôn thi (Chương trình GDPT 2018). Hai dạng câu trộn khoảng một nửa: trắc nghiệm và **tự gõ số** (`questions.kind = 'short'`, `answer_text`): chỉ nhận số nguyên, số thập phân (phẩy hoặc chấm) hoặc phân số `a/b`, giống phần "Trả lời ngắn" của đề thi THPT 2025; kết quả vô tỉ thì đề ghi rõ làm tròn. Server chấm bằng `private.parse_num` / `num_eq` (7/4 = 1,75). Công thức viết LaTeX trong `$...$`, web vẽ bằng **KaTeX** (tải riêng, chỉ khi gặp câu Toán). **Thời gian** = đọc + 2 giây × cấp + 3 + **thời gian nghĩ AI ước lượng** (`think_s`, 10–150) + 5 giây gõ cho câu tự gõ; câu Toán tối đa **180 giây**, chủ đề khác vẫn 90. **Kiểm tra chéo:** giám khảo DeepSeek bật chế độ suy nghĩ, tự giải lại không biết đáp án (tìm web không giúp gì cho bài tính); chỉ giữ câu ra cùng kết quả. Đo thử: 12/12 câu thật qua, giám khảo bắt cả 3 câu cài sai; ~0,3 USD cho 1.000 câu. Lô 6 câu. Vẫn chung **trần 5 USD/tháng**. |
| 72 | Phiên học qua nửa đêm, hoặc đóng tab rồi hôm sau mới mở lại, thì điểm tính cho ngày nào? | Ngày phiên **dừng**, hoặc ngày **hết giờ theo kế hoạch** nếu chốt muộn (giờ VN). Điểm, thời gian học, streak và mức 5 giờ đều theo ngày đó. *(Đề xuất 26/12/2026, chờ duyệt.)* |
| 73 | Người mới vào nhóm có làm mất streak nhóm đã có không? | Không. Người mới được tính **từ hôm sau ngày vào nhóm**; riêng ngày đầu tiên của nhóm thì người vào ngày đó được tính luôn. *(Đề xuất 26/12/2026, chờ duyệt.)* |

## Việc cần nhóm xác nhận trước khi code

1. Deadline.
2. ~~Tên app.~~ Đã chốt: Pauz.
3. Đoạn văn cho Nhóm 3 (Đọc hiểu).
4. Duyệt đáp án nháp của Nhóm 1.
5. Duyệt hướng thiết kế.
