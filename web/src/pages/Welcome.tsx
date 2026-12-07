import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Heart, Hourglass, MessageCircle, Puzzle, Users, Zap } from 'lucide-react';

// Trang chào mừng cho khách chưa đăng nhập: chữ Pauz khổng lồ là nút "dừng lướt" cho bảng tin đang tự cuộn phía sau.
const LETTERS = ['P', 'a', 'u', 'z'];
const TINTS = ['violet', 'sky', 'mint', 'pink', 'orange', 'yellow'];
const FEATURES = [
  { icon: Hourglass, tint: 'sky', title: 'Bình thời gian', body: 'Mỗi ngày bạn có một bình phút lướt. Cạn bình thì mạng xã hội tạm khóa.' },
  { icon: Brain, tint: 'violet', title: 'Kiếm phút bằng não', body: 'Chơi Mini training trả lời nhanh hoặc Lock-in học tập trung để đổi điểm ra phút lướt.' },
  { icon: Users, tint: 'mint', title: 'Có nhóm bạn đồng hành', body: 'Xếp hạng tuần, streak nhóm, và cần bạn duyệt mới được tắt chặn.' },
  { icon: Puzzle, tint: 'yellow', title: 'Extension máy tính', body: 'Chặn Newsfeed, Reels, Shorts, TikTok. Tin nhắn và video bài giảng vẫn dùng tự do.' },
];
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function Post({ i }: { i: number }) {
  return (
    <div className={`wl-post tint-${TINTS[i % TINTS.length]}`}>
      <div className="row"><span className="wl-dot" /><span className="wl-bar" style={{ width: `${40 + ((i * 17) % 40)}%` }} /></div>
      <div className="wl-media" style={{ height: 60 + ((i * 29) % 70) }} />
      <div className="row small muted"><Heart size={14} /> {((i * 137) % 900) + 12} <MessageCircle size={14} /> {(i * 31) % 90}</div>
    </div>
  );
}

function Feed({ col }: { col: number }) {
  const posts = Array.from({ length: 7 }, (_, k) => col * 7 + k);
  // nhân đôi danh sách để vòng cuộn -50% nối liền
  return <div className={`wl-col wl-col-${col}`}>{[...posts, ...posts].map((i, k) => <Post key={k} i={i} />)}</div>;
}

export default function Welcome() {
  const [paused, setPaused] = useState(reducedMotion);
  const [scrolled, setScrolled] = useState(0);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setScrolled((n) => n + 1), 900);
    return () => window.clearInterval(id);
  }, [paused]);

  return (
    <div className={`wl${paused ? ' paused' : ''}`}>
      <header className="wl-top">
        <span className="brand" style={{ padding: 0 }}><span className="brand-mark"><Zap size={20} aria-hidden="true" /></span>Pauz</span>
        <Link className="btn sm" to="/login">Đăng nhập</Link>
      </header>

      <section className="wl-hero">
        <div className="wl-feed" aria-hidden="true">{[0, 1, 2].map((c) => <Feed key={c} col={c} />)}</div>
        <div className="wl-hero-inner">
          <h1 className="sr-only">Pauz: Pause the scroll, own your time</h1>
          <button type="button" className="wl-word" aria-pressed={paused} onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Cho bảng tin cuộn tiếp' : 'Dừng bảng tin đang cuộn'}>
            {LETTERS.map((l, i) => <span key={i} aria-hidden="true" style={{ '--i': i } as CSSProperties}>{l}</span>)}
          </button>
          <p className="wl-slogan">Pause the scroll, <mark>own your time</mark></p>
          <p className="wl-status" aria-live="polite">
            {paused
              ? <><b>Đã dừng.</b> {scrolled > 0 ? `${scrolled} bài đã trôi qua trước khi bạn dừng lại.` : 'Thời gian giờ là của bạn.'}</>
              : <>Bảng tin vẫn đang cuộn: <b className="num">{scrolled}</b> bài đã trôi qua. <i>Bấm vào chữ Pauz để dừng.</i></>}
          </p>
          <div className="row wrap" style={{ justifyContent: 'center', gap: 12 }}>
            <Link className="btn primary" to="/login?mode=up">Bắt đầu miễn phí</Link>
            <Link className="btn" to="/login">Tôi đã có tài khoản</Link>
          </div>
        </div>
      </section>

      <section className="wl-features" aria-labelledby="wl-f">
        <h2 id="wl-f" className="sr-only">Pauz làm gì</h2>
        {FEATURES.map(({ icon: Icon, tint, title, body }) => (
          <article key={title} className={`card tint-${tint} wl-feature`}>
            <span className="wl-ico"><Icon size={22} aria-hidden="true" /></span>
            <h3>{title}</h3>
            <p className="muted">{body}</p>
          </article>
        ))}
      </section>

      <footer className="wl-foot small muted">
        <Link to="/faq">Câu hỏi thường gặp</Link> · <Link to="/privacy">Chính sách quyền riêng tư</Link>
      </footer>
    </div>
  );
}
