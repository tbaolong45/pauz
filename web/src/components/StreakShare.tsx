import { useEffect, useRef, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { STREAK_BADGES } from '../lib/rules';
import { fmtPts } from './ui';

type Props = { name: string; streak: number; best: number; weekPoints: number; onClose: () => void };

const W = 1080;
const H = 1350;
const INK = '#1E1B3A';
const ZAP = 'M13 2 3 14h9l-1 8 10-12h-9l1-8z';
const FLAME = 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z';

/** Vẽ thẻ thành tích streak 1080×1350 (tỉ lệ ảnh dọc Instagram). */
async function drawCard(c: HTMLCanvasElement, { name, streak, best, weekPoints }: Omit<Props, 'onClose'>) {
  await Promise.all(['800 220px "Baloo 2"', '700 48px "Baloo 2"', '600 40px "Be Vietnam Pro"'].map((f) => document.fonts.load(f)));
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string, line = 6) => {
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); }
  };
  const text = (s: string, x: number, y: number, font: string, color = INK, align: CanvasTextAlign = 'center') => {
    g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
  };

  g.fillStyle = '#FFF8EC'; g.fillRect(0, 0, W, H);
  // chấm trang trí theo màu thương hiệu
  ([['#6C47FF', 120, 80, 18], ['#38BDF8', 960, 90, 14], ['#2DD4A0', 70, 1270, 16], ['#FF5FA2', 1000, 1250, 20], ['#FFD23F', 1010, 640, 12]] as const)
    .forEach(([col, x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = col; g.fill(); });

  box(92, 152, 920, 1080, 56, INK, 0);            // bóng đổ lệch
  box(80, 140, 920, 1080, 56, '#FFE8D1');

  box(130, 190, 76, 76, 20, '#6C47FF', 5);        // logo
  g.save(); g.translate(144, 204); g.scale(2, 2); g.fillStyle = '#fff'; g.fill(new Path2D(ZAP)); g.restore();
  text('Pauz', 228, 246, '800 52px "Baloo 2"', INK, 'left');
  text(new Date().toLocaleDateString('vi-VN'), 950, 244, '600 34px "Be Vietnam Pro"', '#5B5876', 'right');

  g.beginPath(); g.arc(540, 480, 150, 0, Math.PI * 2); g.fillStyle = '#FF8A1F'; g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
  g.save(); g.translate(540 - 12 * 11, 480 - 12 * 11); g.scale(11, 11);   // tâm path (12,12) trùng tâm vòng tròn
  const p = new Path2D(FLAME); g.fillStyle = '#fff'; g.fill(p); g.lineWidth = 0.55; g.strokeStyle = INK; g.stroke(p);
  g.restore();

  text(String(streak), 540, 840, '800 230px "Baloo 2"');
  text('ngày streak liên tiếp', 540, 910, '700 52px "Baloo 2"');

  let ns = 56;
  do g.font = `800 ${ns}px "Baloo 2"`; while (g.measureText(name).width > 800 && --ns > 24);
  const nw = g.measureText(name).width;
  g.fillStyle = '#FFD23F'; g.fillRect(540 - nw / 2 - 16, 996 - ns * 0.5, nw + 32, ns * 0.6);
  text(name, 540, 996, `800 ${ns}px "Baloo 2"`, '#6C47FF');

  const badge = [...STREAK_BADGES].reverse().find((d) => best >= d);
  const pills = [`Kỷ lục ${best} ngày`, `Điểm tuần ${fmtPts(weekPoints)}`, badge ? `Huy hiệu ${badge} ngày` : 'Đang tới huy hiệu 3 ngày'];
  // thu nhỏ chữ tới khi 3 ô vừa trong thẻ (rộng 920, chừa lề 40 mỗi bên)
  let size = 32;
  let widths: number[] = [];
  const total = () => widths.reduce((a, b) => a + b, 0) + 16 * (pills.length - 1);
  do {
    g.font = `600 ${size}px "Be Vietnam Pro"`;
    widths = pills.map((s) => g.measureText(s).width + size * 1.2);
  } while (total() > 840 && --size > 18);
  let x = 540 - total() / 2;
  pills.forEach((s, i) => {
    box(x, 1060, widths[i], size * 2.1, size * 1.05, '#fff', 4);
    text(s, x + widths[i] / 2, 1060 + size * 1.4, `600 ${size}px "Be Vietnam Pro"`);
    x += widths[i] + 16;
  });
  text('Lướt có chủ đích cùng Pauz', 540, 1300, '600 34px "Be Vietnam Pro"', '#5B5876');
}

/** Xem trước và lưu ảnh thành tích streak: điện thoại dùng Chia sẻ → "Lưu hình ảnh" vào thư viện ảnh, máy tính tải PNG. */
export default function StreakShare(props: Props) {
  const { name, streak, best, weekPoints, onClose } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState('');
  const fileName = `pauz-streak-${streak}-ngay.png`;

  useEffect(() => {
    const c = canvas.current!;
    drawCard(c, { name, streak, best, weekPoints }).then(() => setUrl(c.toDataURL('image/png')));
  }, [name, streak, best, weekPoints]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const canShare = typeof navigator.canShare === 'function';

  async function share() {
    const f = new File([await (await fetch(url)).blob()], fileName, { type: 'image/png' });
    if (!navigator.canShare?.({ files: [f] })) return setMsg('Trình duyệt này chưa hỗ trợ chia sẻ ảnh, hãy dùng "Tải ảnh về máy".');
    try {
      await navigator.share({ files: [f], title: `Streak ${streak} ngày trên Pauz` });
      setMsg('Đã mở bảng chia sẻ. Chọn "Lưu hình ảnh" để lưu vào thư viện ảnh.');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMsg('Không chia sẻ được, hãy dùng "Tải ảnh về máy".');
    }
  }

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card modal stack" role="dialog" aria-modal="true" aria-labelledby="share-h" style={{ gap: 14 }}>
        <div className="row between">
          <h2 id="share-h">Lưu thành tích streak</h2>
          <button className="btn ghost icon-btn" aria-label="Đóng" onClick={onClose}><X size={20} /></button>
        </div>
        <canvas ref={canvas} hidden />
        {url
          ? <img src={url} alt={`Thẻ thành tích: streak ${streak} ngày`} style={{ width: '100%', borderRadius: 16, border: 'var(--line)' }} />
          : <div className="empty" style={{ aspectRatio: '4 / 5', display: 'grid', placeItems: 'center' }}>Đang tạo ảnh…</div>}
        <div className="grid grid-2 keep-cols" style={{ gap: 10 }}>
          {url
            ? <a className="btn primary block" href={url} download={fileName}
                onClick={() => setMsg('Đã tải ảnh về máy. Trên điện thoại, dùng "Chia sẻ / Lưu vào Ảnh" để lưu thẳng vào thư viện ảnh.')}>
                <Download size={18} aria-hidden="true" /> Tải ảnh về máy
              </a>
            : <button className="btn primary block" disabled><Download size={18} aria-hidden="true" /> Tải ảnh về máy</button>}
          <button className="btn block" disabled={!url || !canShare} onClick={share}><Share2 size={18} aria-hidden="true" /> Chia sẻ / Lưu vào Ảnh</button>
        </div>
        {msg && <p className="small" role="status">{msg}</p>}
      </div>
    </div>
  );
}
