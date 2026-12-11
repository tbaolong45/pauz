# Bàn giao Pauz

Tài liệu hướng dẫn chuyển toàn bộ Pauz (code, web, database, extension, tên miền) sang quyền sở hữu của **bên nhận** (khách hàng). Sau khi làm xong, **bên làm** (người phát triển) không còn giữ tài khoản, mật khẩu hay khóa nào còn dùng được.

> **Nguyên tắc:** bên nhận không cần tin lời hứa của bên làm. Bên nhận **tự đổi mọi khóa bí mật** (phần C). Khi đã đổi, mọi mật khẩu, khóa và bản sao code cũ bên làm còn giữ đều không mở được gì trong app đang chạy.

Đánh dấu `[x]` vào từng mục khi làm xong. Phải làm **theo đúng thứ tự A → E**. Tên menu trong các trang quản trị (GitHub, Supabase…) có thể khác đôi chút theo thời gian.

---

## Pauz gồm những gì

| Thành phần | Nằm ở đâu hiện nay | Chứa gì |
|---|---|---|
| Code | GitHub, repo `tbaolong45/pauz` | Toàn bộ mã nguồn web, extension, database |
| Web app | GitHub Pages: `https://tbaolong45.github.io/pauz/` | Tự build và deploy mỗi lần có commit vào nhánh `main` |
| Database, đăng nhập | Supabase, project `pauz` (ref `pfellgminyfbjpbtqxjn`) | Tài khoản người dùng, điểm, nhóm, tin nhắn, ảnh đại diện |
| AI tạo câu hỏi | DeepSeek, khóa API cất trong Supabase | Chỉ chạy khi bấm tay (tab Actions trên GitHub). Tự dừng ở mức 5 USD/tháng |
| Extension Chrome | [Chrome Web Store](https://chromewebstore.google.com/detail/cpbfpllfonbienlgnjbcmekbgclejhkm); file zip ở trang `/extension` để cài thủ công | Đã lên Store |
| Tên miền riêng | Chưa có | — |

**Các khóa bí mật cần đổi sau bàn giao:**

| Khóa | Cất ở đâu |
|---|---|
| Mật khẩu database Supabase | Supabase |
| JWT secret của Supabase (sinh ra *anon key* và *service role key*) | Supabase |
| `GEN_SECRET`, khóa gọi chức năng tạo câu hỏi | Supabase (Edge Function Secrets) **và** GitHub (Actions secrets), hai nơi phải trùng nhau |
| `DEEPSEEK_API_KEY` | Supabase (Edge Function Secrets) |

---

## A. Trước khi bàn giao (bên làm)

- [ ] Nhận đủ thanh toán theo hợp đồng.
- [ ] Xóa các tài khoản test và tài khoản cá nhân của bên làm trong app: Supabase > **Authentication > Users**. Gửi bên nhận danh sách những tài khoản đã xóa.
- [ ] Nếu bên nhận đã có tên miền: cập nhật code để web chạy ở tên miền đó (xem *Phụ lục 1*). Nếu chưa có thì làm sau, ở bước D.
- [ ] Đổi thông tin liên hệ trong trang Chính sách quyền riêng tư (`web/src/pages/Privacy.tsx`) và link "Dùng thử" trong `README.md` sang của bên nhận.
- [ ] Gửi bên nhận tài liệu này, file `README.md` (cách chạy và deploy) và `docs/DECISIONS.md` (luật nghiệp vụ và lý do).
- [ ] Hẹn một buổi làm chung để thực hiện phần B và C. Hai bên cùng online thì bên làm hỗ trợ được ngay khi có trục trặc.

## B. Bên nhận chuẩn bị tài khoản (bên nhận)

Tạo tài khoản bằng email của công ty hoặc của người chịu trách nhiệm lâu dài. Bật xác thực hai lớp (2FA) cho mọi tài khoản.

- [ ] **GitHub:** tạo tài khoản, hoặc tốt hơn là một **Organization**, ví dụ `pauz-app`.
- [ ] **Supabase:** tạo tài khoản và một **Organization**. Gói Free là đủ để bắt đầu.
- [ ] **DeepSeek** (platform.deepseek.com): tạo tài khoản, nạp tiền nếu muốn dùng chức năng tạo câu hỏi bằng AI.
- [ ] **Google (Chrome Web Store):** đăng ký tài khoản nhà phát triển tại Chrome Web Store Developer Dashboard. Phí 5 USD trả một lần.
- [ ] **Tên miền** (không bắt buộc nhưng nên có): mua **đứng tên bên nhận**, ví dụ ở Cloudflare Registrar hoặc nhà đăng ký Việt Nam.

## C. Chuyển quyền và đổi khóa (hai bên làm chung)

### C1. GitHub

- [ ] *Bên làm:* repo `pauz` > **Settings > General > Danger Zone > Transfer ownership** > nhập tài khoản hoặc Organization của bên nhận.
- [ ] *Bên nhận:* chấp nhận lời mời chuyển repo (GitHub gửi qua email).
- [ ] *Bên nhận:* **Settings > Collaborators and teams**: xóa bên làm nếu còn trong danh sách.
- [ ] *Bên nhận:* **Settings > Deploy keys** và **Settings > Webhooks**: không được có mục nào lạ. Hiện tại là trống.
- [ ] *Bên nhận:* **Settings > Secrets and variables > Actions**: phải có 2 *variables* `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` và 1 *secret* `GEN_SECRET`. Thiếu cái nào thì thêm lại ở bước C3.
- [ ] *Bên nhận:* **Settings > Pages**: phần *Source* chọn **GitHub Actions**.

### C2. Supabase

- [ ] *Bên nhận:* mời bên làm vào Organization của mình (**Organization > Team > Invite**). Lời mời này chỉ để nhận project, sẽ xóa ở bước dưới.
- [ ] *Bên làm:* project `pauz` > **Project Settings > General > Transfer project** > chọn Organization của bên nhận.
- [ ] *Bên nhận:* **Organization > Team**: **xóa bên làm** khỏi Organization.
- [ ] *Bên nhận:* kiểm tra mục **Billing** của Organization là thẻ hoặc gói của mình.

### C3. Đổi khóa: bước quan trọng nhất (bên nhận tự làm, bên làm chỉ hướng dẫn)

Tự đặt giá trị mới và **không gửi cho bên làm**.

- [ ] **Mật khẩu database:** Supabase > **Project Settings > Database > Reset database password**. Lưu vào trình quản lý mật khẩu.
- [ ] **JWT secret:** Supabase > **Project Settings > JWT Keys** (hoặc *API*) > đổi *legacy JWT secret*.
  - Việc này tạo ra **anon key** và **service role key** mới. Mọi người dùng sẽ bị đăng xuất và phải đăng nhập lại một lần.
  - Chức năng đồng bộ extension (`ext-session`) tự nhận service role key mới, không cần làm gì.
- [ ] Sao chép **anon key mới** (Project Settings > API), dán vào GitHub variable `VITE_SUPABASE_ANON_KEY`.
- [ ] **DeepSeek:** tạo API key trên tài khoản DeepSeek của bên nhận > Supabase > **Edge Functions > Secrets** > sửa `DEEPSEEK_API_KEY`.
- [ ] **GEN_SECRET:** tự tạo một chuỗi ngẫu nhiên dài (từ 32 ký tự trở lên) > sửa ở **cả hai nơi**: Supabase *Edge Functions > Secrets* `GEN_SECRET` và GitHub *Actions secrets* `GEN_SECRET`.

### C4. Build lại và kiểm tra

- [ ] GitHub > tab **Actions** > workflow *Deploy web to GitHub Pages* > **Run workflow**. Chờ dấu xanh.
- [ ] Mở web ở địa chỉ mới (`https://<tài-khoản-bên-nhận>.github.io/pauz/`, hoặc tên miền riêng sau bước D) > đăng ký một tài khoản thử > chơi thử một lượt Mini training.
- [ ] Supabase > **Authentication > URL Configuration**: đặt *Site URL* và *Redirect URLs* là địa chỉ web mới.
- [ ] Tải extension mới ở trang `/extension`, cài thử, đăng nhập, mở Facebook để thấy extension chạy.
- [ ] (Không bắt buộc) Thử chức năng tạo câu hỏi: tab **Actions** > *Sinh câu hỏi AI* > **Run workflow** với `calls = 1`. Chờ dấu xanh.

> Địa chỉ `tbaolong45.github.io/pauz/` cũ sẽ ngừng hoạt động sau khi chuyển repo. Ai đang cài extension bản cũ phải tải bản mới.

## D. Tên miền và Chrome Web Store (bên nhận, bên làm hỗ trợ)

- [ ] **Tên miền:** làm theo *Phụ lục 1*.
- [ ] **Chrome Web Store:** tải file zip mới ở trang `/extension` của web > Developer Dashboard > **New item** > tải zip lên > điền mô tả, ảnh chụp màn hình, link chính sách quyền riêng tư (`<địa chỉ web>/privacy`) và email liên hệ của bên nhận > gửi duyệt.
- [x] Sau khi được duyệt: link Store đã gắn vào web (`EXT_STORE` trong `web/src/lib/extension.ts`), dùng ở trang `/extension` và bước 3 của phần thiết lập tài khoản.

## E. Bên làm rút khỏi hệ thống và hai bên xác nhận

### E1. Việc bên làm phải làm

- [ ] Xóa API key DeepSeek cũ trên tài khoản DeepSeek của bên làm.
- [ ] Xóa các file chứa khóa trên máy: `supabase/.env`, `web/.env.local`, `extension/config.js`.
- [ ] Đăng xuất Supabase CLI: `npx supabase logout`.
- [ ] Thu hồi các GitHub Personal Access Token từng dùng cho repo này (GitHub > Settings > Developer settings).
- [ ] Gỡ extension Pauz bản dev khỏi Chrome của bên làm.

### E2. Bên nhận tự kiểm tra bên làm không còn quyền

| Kiểm tra | Kết quả mong đợi |
|---|---|
| GitHub > repo > Settings > Collaborators | Chỉ có người của bên nhận |
| Supabase > Organization > Team | Chỉ có người của bên nhận |
| Supabase > JWT Keys | Đã đổi, có ngày đổi sau ngày bàn giao |
| Supabase > Edge Functions > Secrets | `DEEPSEEK_API_KEY`, `GEN_SECRET` có ngày cập nhật sau ngày bàn giao |
| GitHub > Actions secrets `GEN_SECRET` | Có ngày cập nhật sau ngày bàn giao |
| Supabase > Authentication > Users | Không còn tài khoản của bên làm (theo danh sách ở phần A) |
| Tài khoản tên miền, Chrome Web Store, DeepSeek | Đứng tên bên nhận |

### E3. Biên bản bàn giao

Hai bên ký biên bản ghi rõ:

- Ngày bàn giao và danh sách thành phần đã nhận (bảng *Pauz gồm những gì*).
- Bên nhận **đã tự đổi** mật khẩu database, JWT secret, `GEN_SECRET`, `DEEPSEEK_API_KEY` và đã xóa bên làm khỏi GitHub, Supabase. Từ thời điểm này, việc truy cập hệ thống thuộc trách nhiệm của bên nhận.
- Thời hạn bảo hành sửa lỗi và cách tính phí cho yêu cầu mới (theo hợp đồng).
- Cam kết của bên làm: không sử dụng lại hay bán lại mã nguồn, giữ bí mật dữ liệu người dùng mà bên làm từng tiếp cận trong quá trình phát triển.

> Sau bàn giao, nếu cần bên làm sửa lỗi, bên nhận **mời tạm** bên làm vào repo GitHub (quyền *Write*). Không đưa mật khẩu hay khóa Supabase. Sửa xong thì xóa quyền.

---

## Phụ lục 1: Gắn tên miền riêng

1. **Bên nhận**, ở trang quản lý DNS của tên miền:
   - Dùng tên miền gốc (`pauz.vn`): thêm 4 bản ghi `A` trỏ tới `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`.
   - Hoặc dùng tên miền con (`app.pauz.vn`): thêm bản ghi `CNAME` trỏ tới `<tài-khoản-github-bên-nhận>.github.io`.
2. **Bên nhận**, trên GitHub: repo > **Settings > Pages > Custom domain** > nhập tên miền > chờ kiểm tra xong > bật **Enforce HTTPS**.
3. **Người kỹ thuật** sửa code. Cần quyền ghi repo, không cần khóa nào:
   - `.github/workflows/pages.yml`: `VITE_BASE` đổi thành `/`; `PAUZ_APP_URL` đổi thành `https://<tên-miền>/`.
   - `extension/manifest.json`: trong `matches` của `app-bridge.js`, đổi `https://tbaolong45.github.io/pauz/*` thành `https://<tên-miền>/*`.
   - Commit vào `main`. Web và file zip extension tự build lại.
4. **Bên nhận:** Supabase > Authentication > URL Configuration > đổi *Site URL* và *Redirect URLs* sang tên miền.
5. Kiểm tra lại như ở bước C4, rồi tải zip mới lên Chrome Web Store.

## Phụ lục 2: Chi phí vận hành (bên nhận trả)

| Khoản | Mức |
|---|---|
| Supabase | Gói Free; gói Pro khoảng 25 USD/tháng khi đông người dùng |
| GitHub Pages | Miễn phí |
| DeepSeek (tạo câu hỏi) | Chỉ tốn tiền khi bấm chạy; code tự dừng ở 5 USD/tháng |
| Tên miền | Khoảng 300.000đ/năm cho `.com` |
| Chrome Web Store | 5 USD, trả một lần |
