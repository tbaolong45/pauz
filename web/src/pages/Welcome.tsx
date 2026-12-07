import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Heart, Hourglass, MessageCircle, MousePointerClick, Puzzle, RotateCcw, Users, Zap } from 'lucide-react';
import { Bar } from '../components/ui';
import { TANK_MAX_MIN } from '../lib/rules';

// Trang chào mừng cho khách chưa đăng nhập (docs/ideas/welcome-page.md): bảng tin giả tự cuộn làm cạn một bình thời gian demo;
// cạn hết thì khóa như extension, bấm chữ Pauz trước đó thì dừng và giữ lại số phút còn lại.
const TANK = 10; // phút trong bình demo
const TICK_MS = 1500; // mỗi bài trôi qua tốn 1 phút: cạn bình sau ~15 giây
const LETTERS = ['P', 'a', 'u', 'z'];
const TINTS = ['violet', 'sky', 'mint', 'pink', 'orange', 'yellow'];
const STEPS = [
  { tint: 'violet', title: 'Cài Pauz', body: 'Extension chặn Newsfeed, Reels, Shorts, TikTok. Tin nhắn và video bài giảng vẫn dùng bình thường.' },
  { tint: 'sky', title: 'Lướt là tốn phút trong bình', body: `Bình chứa tối đa ${TANK_MAX_MIN} phút lướt, dùng chung mọi thiết bị. Cạn bình là mạng xã hội tạm khóa.` },
  { tint: 'mint', title: 'Muốn thêm phút? Tự kiếm', body: 'Chơi Mini training hoặc Lock-in học để lấy điểm, rồi đổi điểm ra phút lướt.' },
];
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
  // giảm chuyển động: bảng tin đứng yên, bình đầy cho tới khi khách tự bấm Pauz
  const [paused, setPaused] = useState(reducedMotion);
  const [touched, setTouched] = useState(false);
  const [passed, setPassed] = useState(0);
  const left = TANK - passed;
  const locked = left <= 0;

  useEffect(() => {
    if (paused || locked) return;
    const id = window.setInterval(() => setPassed((n) => Math.min(TANK, n + 1)), TICK_MS);
    return () => window.clearInterval(id);
  }, [paused, locked]);

  const restart = () => { setPassed(0); setPaused(false); };
  const toggle = () => { setTouched(true); if (locked) restart(); else setPaused((p) => !p); };

  // chỉ đổi chữ khi đổi trạng thái (không đổi mỗi giây) để trình đọc màn hình không bị đọc liên tục
  const status = locked ? `Lướt ${TANK} bài là cạn bình. Trên máy thật, Pauz khóa bảng tin ngay lúc này.`
    : !paused ? 'Mỗi bài trôi qua tốn 1 phút lướt.'
    : touched ? `Đã dừng. Bạn giữ lại ${left} phút cho việc quan trọng.`
    : `Bảng tin đang đứng yên, bình còn đủ ${TANK} phút.`;

  return (
    <div className={`wl${paused || locked ? ' paused' : ''}${paused && touched && !locked ? ' owned' : ''}`}>
      <header className="wl-top">
        <span className="brand" style={{ padding: 0 }}><span className="brand-mark"><Zap size={20} aria-hidden="true" /></span>Pauz</span>
        <Link className="btn sm" to="/login">Đăng nhập</Link>
      </header>

      <section className="wl-hero">
        <div className="wl-feed" aria-hidden="true">{[0, 1, 2].map((c) => <Feed key={c} col={c} />)}</div>
        <div className="wl-hero-inner">
          <h1 className="sr-only">Pauz: Pause the scroll, own your time</h1>
          <button type="button" className="wl-word" aria-pressed={paused && !locked} onClick={toggle}
            aria-label={locked ? 'Cho bảng tin chạy lại từ đầu' : paused ? 'Cho bảng tin cuộn tiếp' : 'Dừng bảng tin đang cuộn'}>
            {LETTERS.map((l, i) => <span key={i} aria-hidden="true" style={{ '--i': i } as CSSProperties}>{l}</span>)}
          </button>
          {/* ẩn bằng visibility để khối bên dưới không nhảy lên */}
          <span className="chip wl-hint" aria-hidden="true" style={touched || locked ? { visibility: 'hidden' } : undefined}>
            <MousePointerClick size={16} /> {paused ? 'Bấm vào Pauz để xem điều gì xảy ra' : 'Bấm vào Pauz để dừng'}
          </span>
          <p className="wl-slogan">Pause the scroll, <mark>own your time</mark></p>

          <div className={`card wl-tank${locked ? ' tint-sky' : ''}`}>
            {locked ? (
              <div className="row" style={{ gap: 12 }}>
                <span className="icon-chip" style={{ background: 'var(--sky)' }}><Hourglass size={20} aria-hidden="true" /></span>
                <h2 className="wl-tank-h">Bình thời gian đã cạn</h2>
              </div>
            ) : (
              <>
                <div className="row between wrap" style={{ gap: 8 }}>
                  <span className="row" style={{ gap: 8, fontWeight: 700 }}><Hourglass size={18} color="var(--sky)" aria-hidden="true" /> Bình thời gian</span>
                  <b className="num">Còn {left} phút</b>
                </div>
                <Bar value={left} max={TANK} color={left * 3 < TANK ? 'var(--red)' : 'var(--sky)'} label="Bình thời gian demo" />
              </>
            )}
            <p className="wl-status" aria-live="polite">{status}</p>
            {locked && <button type="button" className="btn" onClick={restart}><RotateCcw size={16} aria-hidden="true" /> Thử lại</button>}
          </div>

          <div className="row wrap" style={{ justifyContent: 'center', gap: 12 }}>
            <Link className="btn primary" to="/login?mode=up">Bắt đầu miễn phí</Link>
            <Link className="btn" to="/login">Tôi đã có tài khoản</Link>
          </div>
        </div>
      </section>

      <section className="wl-section" aria-labelledby="wl-how">
        <h2 id="wl-how">Cách hoạt động</h2>
        <ol className="wl-grid wl-steps">
          {STEPS.map(({ tint, title, body }, i) => (
            <li key={title} className="card wl-feature">
              <span className="icon-chip num" style={{ background: `var(--${tint})`, width: 44, height: 44 }}>{i + 1}</span>
              <h3>{title}</h3>
              <p className="muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="wl-section" aria-labelledby="wl-f">
        <h2 id="wl-f">Pauz có gì</h2>
        <div className="wl-grid">
          {FEATURES.map(({ icon: Icon, tint, title, body }) => (
            <article key={title} className={`card tint-${tint} wl-feature`}>
              <span className="wl-ico"><Icon size={22} aria-hidden="true" /></span>
              <h3>{title}</h3>
              <p className="muted">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="wl-section" aria-labelledby="wl-cta">
        <div className="card tint-violet wl-cta">
          <h2 id="wl-cta">Pause the scroll, own your time</h2>
          <Link className="btn primary" to="/login?mode=up">Bắt đầu miễn phí</Link>
        </div>
      </section>

      <footer className="wl-foot small muted">
        <Link to="/faq">Câu hỏi thường gặp</Link> · <Link to="/privacy">Chính sách quyền riêng tư</Link>
      </footer>
    </div>
  );
}
