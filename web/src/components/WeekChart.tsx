import { useState } from 'react';
import { STREAK_GOAL } from '../lib/rules';
import type { Summary } from '../lib/types';
import { fmtPts } from './ui';

const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** Điểm 7 ngày gần nhất. Một chuỗi nên không cần chú thích; đường nét đứt là mốc streak. */
export default function WeekChart({ history, height = 160 }: { history: Summary['history']; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(STREAK_GOAL * 1.2, ...history.map((h) => h.points));
  const goalTop = `${(1 - STREAK_GOAL / max) * 100}%`;
  const label = (d: string) => DOW[new Date(`${d}T00:00:00`).getDay()];

  return (
    <div className="stack" style={{ gap: 8, flex: 1, minHeight: 0 }}>
      <div style={{ position: 'relative', flex: 1, minHeight: height, marginTop: 24 }}>
        <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: goalTop, borderTop: '2px dashed #B8B5CC' }} />
        <span aria-hidden="true" className="small muted" style={{ position: 'absolute', left: 0, top: `calc(${goalTop} - 22px)` }}>Mốc streak {STREAK_GOAL}</span>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', gap: 2, borderBottom: '1px solid #B8B5CC' }}>
          {history.map((h, i) => {
            const last = i === history.length - 1;
            return (
              <div key={h.day} tabIndex={0} aria-label={`${label(h.day)}: ${h.points} điểm`}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                style={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', position: 'relative', cursor: 'default' }}>
                {(hover === i || (last && hover === null)) && (
                  <span className="small" style={{ position: 'absolute', bottom: `calc(${(h.points / max) * 100}% + 6px)`, fontWeight: 700,
                    background: hover === i ? 'var(--ink)' : 'transparent', color: hover === i ? '#fff' : 'var(--ink)', padding: '2px 8px', borderRadius: 8, whiteSpace: 'nowrap' }}>
                    {fmtPts(h.points)}đ{hover === i && ` · ${h.study_min} phút học`}
                  </span>
                )}
                <span style={{ width: 'min(28px, 60%)', height: `${(h.points / max) * 100}%`, minHeight: h.points ? 4 : 0,
                  background: hover === null || hover === i ? 'var(--violet)' : '#B9A8FF', borderRadius: '4px 4px 0 0', transition: 'background 120ms' }} />
              </div>
            );
          })}
        </div>
      </div>
      <div className="row small muted" style={{ gap: 2 }} aria-hidden="true">
        {history.map((h, i) => <span key={h.day} style={{ flex: 1, textAlign: 'center', fontWeight: i === history.length - 1 ? 700 : 400 }}>{i === history.length - 1 ? 'Nay' : label(h.day)}</span>)}
      </div>
      <table className="sr-only">
        <caption>Điểm 7 ngày qua</caption>
        <thead><tr><th>Ngày</th><th>Điểm</th><th>Phút học</th></tr></thead>
        <tbody>{history.map((h) => <tr key={h.day}><td>{h.day}</td><td>{h.points}</td><td>{h.study_min}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
