import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AVATAR_ICONS, photoUrl, type Look } from '../lib/avatar';

/** Ảnh tải lên (nếu được xem), không thì hình có sẵn, không nữa thì chữ cái đầu. id cần để lấy ảnh. */
export function Avatar({ id, p, size = 40 }: { id?: string; p: Look; size?: number }) {
  const key = id && p.avatar_photo_at ? `${id}:${p.avatar_photo_at}` : null;
  const [got, setGot] = useState<[string, string | null] | null>(null);
  useEffect(() => {
    if (!id || !p.avatar_photo_at) return;
    let live = true;
    photoUrl(id, p.avatar_photo_at).then((u) => { if (live) setGot([`${id}:${p.avatar_photo_at}`, u]); });
    return () => { live = false; };
  }, [id, p.avatar_photo_at]);
  const url = got && got[0] === key ? got[1] : null;
  const Icon = p.avatar_icon ? AVATAR_ICONS[p.avatar_icon]?.[0] : undefined;
  return (
    <span className="avatar" style={{ background: p.avatar_color, width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {url ? <img src={url} alt="" onError={() => setGot([key!, null])} />
        : Icon ? <Icon size={Math.round(size * 0.56)} strokeWidth={2.4} />
        : p.display_name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

export function Bar({ value, max, color, label }: { value: number; max: number; color: string; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <span style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function StatCard({ icon, tint, label, value, children }: {
  icon: ReactNode; tint: string; label: string; value: ReactNode; children?: ReactNode;
}) {
  return (
    <div className={`card tint-${tint}`}>
      <div className="stat-label">
        <span className="icon-chip" style={{ background: `var(--${tint})` }}>{icon}</span>
        {label}
      </div>
      <div className="stat-value">{value}</div>
      {children}
    </div>
  );
}

/** Thông báo ngắn ở đáy màn hình. */
export function useToast(): [ReactNode, (msg: string) => void] {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 3200);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [msg ? <div className="toast" role="status">{msg}</div> : null, show];
}

/** Đồng hồ cập nhật mỗi `ms`. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

export const fmtMin = (sec: number) => `${Math.floor(sec / 60)}`;
export const fmtClock = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
export const fmtPts = (n: number) => n.toLocaleString('vi-VN');

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Số chạy từ giá trị cũ tới giá trị mới. */
export function CountUp({ value, ms = 650 }: { value: number; ms?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reducedMotion() || from.current === value) { from.current = value; setShown(value); return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      setShown(Math.round(a + (value - a) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = value; };
  }, [value, ms]);
  return <>{fmtPts(shown)}</>;
}

const CONFETTI_COLORS = ['#6C47FF', '#38BDF8', '#2DD4A0', '#FF5FA2', '#FF8A1F', '#FFD23F'];
type Piece = { left: number; x: number; r: number; d: number; delay: number; color: string; round: boolean };

/** Pháo giấy ăn mừng: [phần tử cần render, hàm bắn]. */
export function useConfetti(): [ReactNode, () => void] {
  const [pieces, setPieces] = useState<Piece[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const fire = useCallback(() => {
    if (reducedMotion()) return;
    setPieces(Array.from({ length: 60 }, () => ({
      left: Math.random() * 100, x: (Math.random() - 0.5) * 240, r: (Math.random() - 0.5) * 1080,
      d: 1.6 + Math.random() * 1.4, delay: Math.random() * 0.35,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)], round: Math.random() < 0.3,
    })));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPieces([]), 3400);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const node = pieces.length ? (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, background: p.color, borderRadius: p.round ? '50%' : 3,
          ['--x' as string]: `${p.x}px`, ['--r' as string]: `${p.r}deg`, ['--d' as string]: `${p.d}s`, ['--delay' as string]: `${p.delay}s` }} />
      ))}
    </div>
  ) : null;
  return [node, fire];
}
