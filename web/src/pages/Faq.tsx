import { Link } from 'react-router-dom';

const FAQ: [string, string][] = [
  ['App hoạt động thế nào?', 'Bạn có một "bình thời gian" để lướt mạng xã hội (TikTok, Facebook, Instagram, YouTube). Bình chứa tối đa 45 phút. Muốn nạp thêm, bạn kiếm điểm bằng Mini training hoặc Lock-in học, rồi tự bấm đổi điểm ra phút.'],
  ['Kiếm điểm bằng cách nào?', 'Mini training: 10 câu mỗi lượt, câu Dễ 5đ, Trung bình 10đ, Khó 15đ, Rất khó 20đ. Mỗi câu có 15–90 giây tùy độ dài và độ khó (câu Toán lớp 5–12 tới 3 phút, có câu tự gõ đáp án số); trả lời trong 1/3 thời gian được ×1.5, trong 2/3 được ×1.2; đúng liên tiếp 3/5/10 câu được thưởng +5/+10/+20. Học tập: 5đ mỗi phút, hoàn thành trọn phiên 25/35/45 phút được thưởng +25/+50/+75, học nhóm được ×1.1.'],
  ['Đổi điểm ra phút giá bao nhiêu?', 'Giá tăng dần theo tổng số phút đã đổi trong ngày: phút 1–15 là 60đ/phút, phút 16–30 là 80đ/phút, từ phút 31 là 100đ/phút. Bạn không đổi quá hạn mức lướt mỗi ngày đã chọn (mặc định 45, tối đa 90 phút).'],
  ['Streak là gì?', 'Đạt 300 điểm trong một ngày là giữ được streak. Mỗi tháng có 4 lượt khôi phục, dùng được trong vòng 24 giờ sau ngày bị lỡ. Bình đầy thì không đổi thêm phút được, nhưng điểm vẫn tính cho streak và bảng xếp hạng.'],
  ['Ví điểm và bình có bị reset không?', 'Có. Ví điểm và bình thời gian về 0 lúc 00:00 (giờ Việt Nam) mỗi ngày.'],
  ['Học quá nhiều thì sao?', 'Chỉ 5 giờ học đầu tiên mỗi ngày được tính điểm. Quá mốc bạn vẫn học được nhưng không cộng thêm, để bạn còn nghỉ ngơi.'],
  ['Nhóm và phòng học khác nhau thế nào?', 'Nhóm (tối đa 8 người, mỗi người 1 nhóm) là nơi chat, đua bảng xếp hạng tuần và giữ streak nhóm. Phòng học (tối đa 10 người) dùng để Lock-in cùng nhau; ai trùng giờ học từ 80% và hoàn thành trọn phiên được ×1.1 điểm.'],
  ['Web app có chặn mạng xã hội không?', 'Web app dùng để chơi, học, xem thống kê và nhóm. Việc chặn và trừ phút trên máy tính do extension Pauz đảm nhận (trang Extension trong thanh bên có hướng dẫn cài). App Android sẽ có ở bản sau.'],
  ['Bỏ cuộc là gì?', 'Khi bình cạn hoặc hết hạn mức ngày, extension có nút Bỏ cuộc: trả lời 2 câu tự nhìn lại và ghi lý do (ít nhất 15 ký tự) để lướt thêm 10 phút, tối đa 3 lần/ngày. Lý do được gửi vào nhóm (dùng một mình thì lưu vào nhật ký). Bỏ cuộc không trừ điểm, không mất streak.'],
  ['Đang học mà lỡ mở Facebook thì sao?', 'Extension hiện cảnh báo và đếm ngược 5 giây. Rời trang trong 5 giây thì không sao; ở lại thì phiên học bị dừng, bạn nhận điểm cho số phút đã học nhưng mất thưởng hoàn thành.'],
  ['Muốn tắt chặn hoặc gỡ extension?', 'Bấm "Xin tắt chặn / gỡ" trong extension. Yêu cầu hiện trong chat nhóm, một bạn bất kỳ bấm "Cấp mã 6 số" và gửi mã cho bạn (mã hiệu lực 10 phút). Không ai cấp thì sau 24 giờ bạn tự mở được, cả nhóm sẽ được báo.'],
  ['Dữ liệu của mình được dùng thế nào?', 'App chỉ lưu dữ liệu tối thiểu để tính điểm và hiển thị cho nhóm của bạn. Người dưới 16 tuổi cần phụ huynh đồng ý trước khi dùng.'],
];

export default function Faq() {
  return (
    <div style={{ maxWidth: 760 }}>
      <div className="page-head"><div><h1>Câu hỏi thường gặp</h1><p className="muted">Chưa thấy câu trả lời? Hỏi nhóm phát triển nhé.</p></div></div>
      <div className="stack" style={{ gap: 12 }}>
        {FAQ.map(([q, a]) => (
          <details key={q} className="card" style={{ padding: '16px 20px' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700, minHeight: 32 }}>{q}</summary>
            <p style={{ marginTop: 10 }} className="muted">{a}</p>
          </details>
        ))}
      </div>
      <Link className="btn" to="/" style={{ marginTop: 20 }}>Về trang chủ</Link>
    </div>
  );
}
