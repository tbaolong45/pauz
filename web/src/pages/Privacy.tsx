import { ShieldCheck } from 'lucide-react';

// Chính sách quyền riêng tư (Chrome Web Store yêu cầu). Giữ khớp với những gì extension/background.js thật sự gửi lên server.
export default function Privacy() {
  return (
    <article className="stack" style={{ maxWidth: 820, gap: 18 }}>
      <h1 className="row"><ShieldCheck size={30} color="#047857" aria-hidden="true" /> Chính sách quyền riêng tư</h1>
      <p className="muted"><i>Áp dụng cho web app Pauz và extension "Pauz – lướt có chủ đích". Cập nhật 07/12/2026.</i></p>

      <section className="card stack">
        <h2>Pauz thu thập gì</h2>
        <ul className="stack" style={{ margin: 0, paddingLeft: 20, gap: 6 }}>
          <li><b>Tài khoản:</b> email và mật khẩu để đăng nhập (mật khẩu do dịch vụ xác thực Supabase lưu dạng mã hóa, Pauz không đọc được).</li>
          <li><b>Hồ sơ:</b> tên hiển thị, avatar (hình có sẵn hoặc ảnh bạn tự tải lên), độ tuổi, chủ đề quan tâm, mục tiêu, hạn mức lướt mỗi ngày.</li>
          <li><b>Hoạt động trong app:</b> điểm, câu trả lời Mini training, phiên học Lock-in, nhóm bạn, tin nhắn và cảm xúc trong nhóm.</li>
          <li><b>Từ extension:</b> <b>số giây</b> bạn lướt các khu vực bị chặn, tên trang (ví dụ <code className="code">facebook.com</code>) khi bạn mở trang đó lúc đang Lock-in, lý do và câu trả lời khi bạn bấm Bỏ cuộc, yêu cầu tắt chặn hoặc gỡ extension.</li>
        </ul>
      </section>

      <section className="card stack">
        <h2>Extension đọc gì trên trình duyệt</h2>
        <p>Extension chỉ chạy trên <b>tiktok.com, facebook.com, instagram.com, youtube.com</b> và trang Pauz. Trên 4 trang mạng xã hội, nó đọc <b>địa chỉ (URL) của tab</b> ngay trên máy bạn để biết bạn đang ở khu vực bị chặn (Newsfeed, Reels, Shorts…) hay khu vực tự do (tin nhắn, nhóm, video bài giảng).</p>
        <p><b>Extension không bao giờ</b> đọc nội dung trang, bài viết, tin nhắn, mật khẩu, hay bất kỳ trang web nào khác. Địa chỉ trang không được gửi lên server; chỉ số giây lướt và tên trang trong trường hợp vi phạm Lock-in nói ở trên.</p>
      </section>

      <section className="card stack">
        <h2>Dùng để làm gì, ai thấy</h2>
        <ul className="stack" style={{ margin: 0, paddingLeft: 20, gap: 6 }}>
          <li>Chỉ để vận hành Pauz: tính bình thời gian, điểm, streak, bảng xếp hạng nhóm và mã duyệt.</li>
          <li><b>Bạn cùng nhóm</b> thấy tên, avatar, điểm, streak, tin nhắn, lý do bỏ cuộc và yêu cầu tắt chặn của bạn. Ảnh avatar tự tải lên <b>chỉ bạn cùng nhóm</b> thấy; người khác thấy hình có sẵn.</li>
          <li>Pauz <b>không bán</b> dữ liệu, <b>không</b> dùng cho quảng cáo, <b>không</b> chia sẻ cho bên thứ ba ngoài nhà cung cấp hạ tầng (Supabase lưu cơ sở dữ liệu, GitHub Pages phục vụ trang web).</li>
        </ul>
      </section>

      <section className="card stack">
        <h2>Quyền của bạn</h2>
        <ul className="stack" style={{ margin: 0, paddingLeft: 20, gap: 6 }}>
          <li>Sửa hồ sơ, đổi hoặc xóa ảnh avatar bất cứ lúc nào trong mục Hồ sơ.</li>
          <li>Gỡ extension bất cứ lúc nào: extension ngừng đọc ngay; nhóm của bạn sẽ nhận một thông báo đã gỡ.</li>
          <li>Yêu cầu xóa tài khoản và toàn bộ dữ liệu: liên hệ nhà phát triển qua <b>email ghi trên trang Chrome Web Store của Pauz</b>.</li>
          <li>Người dưới 16 tuổi cần phụ huynh biết và đồng ý trước khi dùng.</li>
        </ul>
      </section>
    </article>
  );
}
