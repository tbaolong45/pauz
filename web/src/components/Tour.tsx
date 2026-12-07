import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Brain, Flame, Hourglass, Puzzle, Sparkles, Users } from 'lucide-react';

type Slide = { icon: ComponentType<{ size?: number }>; tint: string; title: string; body: string[] };

const SLIDES: Slide[] = [
  { icon: Sparkles, tint: 'violet', title: 'Chào mừng tới Pauz', body: [
    'Pauz không cấm bạn lướt mạng xã hội. Nó giúp bạn lướt có chủ đích.',
    'Xem nhanh 5 điều dưới đây (mất 1 phút) để biết cách dùng.' ] },
  { icon: Hourglass, tint: 'sky', title: '1. Bình thời gian', body: [
    'Mỗi phút lướt TikTok, Facebook, Instagram, YouTube trừ dần vào bình. Bình chứa tối đa 45 phút.',
    'Bình và ví điểm về 0 lúc 00:00 mỗi ngày.' ] },
  { icon: Brain, tint: 'mint', title: '2. Kiếm điểm, đổi ra phút', body: [
    'Mini training: 10 câu mỗi lượt, trả lời nhanh được thêm điểm. Học tập (Lock-in): 5 điểm mỗi phút.',
    'Ở Trang chủ, bấm "+5 / +10 / +20 phút" để đổi điểm lấy phút lướt.' ] },
  { icon: Puzzle, tint: 'yellow', title: '3. Extension trên máy tính', body: [
    'Cài extension để Pauz trừ phút và hiện màn hình nhắc khi bình cạn hoặc hết hạn mức ngày.',
    'Đang Lock-in mà mở trang mạng xã hội: cảnh báo 5 giây, ở lại thì phiên học bị dừng.' ] },
  { icon: Users, tint: 'pink', title: '4. Nhóm bạn', body: [
    'Chat, đua bảng xếp hạng tuần, giữ streak nhóm. Ai bỏ cuộc thì lý do được gửi vào nhóm.',
    'Muốn tắt chặn hoặc gỡ extension phải xin mã duyệt 6 số từ một bạn trong nhóm (hoặc chờ 24 giờ).' ] },
  { icon: Flame, tint: 'orange', title: '5. Streak', body: [
    'Đạt 300 điểm một ngày là giữ chuỗi. Mỗi tháng có 4 lượt khôi phục.',
    'Bấm "Lưu ảnh" ở thẻ Streak để lưu thành tích vào máy và khoe với bạn bè.' ] },
];

/** Hướng dẫn cho người mới: hiện một lần sau khi cam kết, mở lại được từ thanh bên. */
export default function Tour({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const s = SLIDES[i];
  const last = i === SLIDES.length - 1;
  useEffect(() => { ref.current?.focus(); }, [i]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop">
      <div ref={ref} tabIndex={-1} className={`card modal tint-${s.tint} stack`} role="dialog" aria-modal="true" aria-labelledby="tour-h"
        style={{ gap: 18, padding: 28, outline: 'none' }}>
        <div className="row between">
          <span className="icon-chip" style={{ background: `var(--${s.tint})`, width: 56, height: 56 }}><s.icon size={28} /></span>
          <button className="btn ghost sm" onClick={onClose}>Bỏ qua</button>
        </div>
        <h2 id="tour-h" style={{ fontSize: '1.7rem' }}>{s.title}</h2>
        {s.body.map((p) => <p key={p}>{p}</p>)}
        <div className="dots" aria-label={`Bước ${i + 1}/${SLIDES.length}`}>{SLIDES.map((_, j) => <i key={j} className={j === i ? 'on' : ''} />)}</div>
        <div className="row between">
          <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>Quay lại</button>
          <button className="btn primary" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? 'Bắt đầu dùng' : 'Tiếp'}</button>
        </div>
      </div>
    </div>
  );
}
