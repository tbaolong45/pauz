import { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, ShieldAlert, Square } from 'lucide-react';
import { useApp } from '../lib/app';
import { rpc, supabase } from '../lib/supabase';
import type { StudySession } from '../lib/types';
import { CountUp, fmtClock, useConfetti, useNow } from './ui';

export type StudyResult = { total: number; base: number; bonus: number; minutes: number; completed: boolean; group_bonus: boolean; cap_reached: boolean; stop_reason?: string | null; day?: string };

/** Đồng hồ Lock-in; hết giờ tự chốt phiên với server. */
export default function StudyTimer({ session, onDone }: { session: StudySession; onDone: (r: StudyResult) => void }) {
  const { clockOffset, refresh } = useApp();
  const now = useNow(250) + clockOffset;
  const [busy, setBusy] = useState(false);
  const fired = useRef(false);
  const end = new Date(session.started_at).getTime() + session.planned_min * 60_000;
  const left = (end - now) / 1000;

  // onDone trong ref: trang Room truyền hàm inline, nếu để trong deps thì kênh realtime bị tạo lại mỗi lần render
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; });
  const finish = useCallback(async () => {
    if (fired.current) return;
    fired.current = true;
    setBusy(true);
    try {
      const r = await rpc<StudyResult>('finish_study', { p_session: session.id });
      await refresh();
      if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted')
        new Notification('Pauz', { body: r.completed ? `Hoàn thành phiên học! +${r.total} điểm` : r.stop_reason ? `Phiên học bị dừng: ${r.stop_reason}` : 'Phiên học đã dừng.' });
      onDoneRef.current(r);
    } catch {
      fired.current = false;
      setBusy(false);
    }
  }, [session.id, refresh]);

  // Extension có thể dừng phiên (mở trang blacklist quá 5 giây): nghe realtime, kiểm tra khi quay lại tab và mỗi 15 giây.
  // finish_study với phiên đã chốt chỉ trả lại kết quả cũ (kèm stop_reason), không cộng thêm điểm.
  useEffect(() => {
    const check = async () => {
      const { data } = await supabase.from('study_sessions').select('ended_at').eq('id', session.id).single();
      if (data?.ended_at) finish();
    };
    const ch = supabase.channel(`study:${session.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'study_sessions', filter: `id=eq.${session.id}` },
        (p) => { if ((p.new as StudySession).ended_at) finish(); })
      .subscribe();
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    const id = window.setInterval(check, 15_000);
    return () => { supabase.removeChannel(ch); document.removeEventListener('visibilitychange', onVis); window.clearInterval(id); };
  }, [session.id, finish]);

  // chờ thêm 1 giây sau 00:00 cho chắc đã qua mốc phía server
  useEffect(() => { if (left <= -1) finish(); }, [left, finish]);

  const pct = Math.min(100, Math.max(0, 100 - (left / (session.planned_min * 60)) * 100));

  return (
    <div className="card tint-mint stack" style={{ alignItems: 'center', textAlign: 'center', padding: '40px 24px', gap: 18 }}>
      <span className="chip" style={{ background: 'var(--mint)' }}><Lock size={14} aria-hidden="true" /> Đang Lock-in {session.planned_min} phút{session.room_id ? ' · học nhóm' : ''}</span>
      <div style={{ position: 'relative', width: 'min(280px, 70vw)', aspectRatio: '1' }}>
        <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" style={{ transform: 'rotate(-90deg)' }}>
          <circle cx="50" cy="50" r="44" fill="#fff" stroke="#1E1B3A" strokeWidth="3" />
          <circle cx="50" cy="50" r="44" fill="none" stroke="var(--mint)" strokeWidth="7" strokeLinecap="round"
            strokeDasharray={`${(pct / 100) * 276.5} 276.5`} style={{ transition: 'stroke-dasharray 300ms linear' }} />
        </svg>
        <div className="num" role="timer" aria-label="Thời gian còn lại"
          style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 'clamp(2.6rem, 9vw, 3.6rem)' }}>
          {fmtClock(left)}
        </div>
      </div>
      <p className="muted" style={{ maxWidth: 420 }}>
        Tập trung vào việc của bạn. Dừng sớm vẫn được 5 điểm/phút, nhưng mất thưởng hoàn thành.
        Có extension: mở TikTok, Facebook, Instagram hoặc YouTube sẽ bị cảnh báo, ở lại quá 5 giây thì phiên dừng.
      </p>
      <button className="btn" disabled={busy} onClick={() => { if (confirm('Dừng phiên học sớm? Bạn sẽ không nhận thưởng hoàn thành.')) finish(); }}>
        <Square size={16} aria-hidden="true" /> {busy ? 'Đang chốt…' : 'Dừng sớm'}
      </button>
    </div>
  );
}

export function StudyResultCard({ r, onClose }: { r: StudyResult; onClose: () => void }) {
  const today = useApp().summary?.today.day;
  const [confetti, fire] = useConfetti();
  useEffect(() => { if (r.completed) fire(); }, [r.completed, fire]);
  return (
    <div className="card tint-yellow stack" style={{ textAlign: 'center', alignItems: 'center', padding: 32 }}>
      <h2 style={{ fontSize: '1.8rem' }}>{r.completed ? 'Hoàn thành phiên học!' : r.stop_reason ? 'Phiên học bị dừng' : 'Đã dừng phiên học'}</h2>
      {r.stop_reason && (
        <p className="row" role="alert" style={{ background: '#FFE4E8', border: 'var(--line)', borderRadius: 14, padding: '8px 14px', fontWeight: 600 }}>
          <ShieldAlert size={20} color="var(--red)" aria-hidden="true" style={{ flexShrink: 0 }} /> {r.stop_reason}. Bạn vẫn nhận điểm cho số phút đã học, nhưng mất thưởng hoàn thành.
        </p>
      )}
      <div className="num pop" style={{ fontSize: '3rem' }}>+<CountUp value={r.total} ms={1000} /> điểm</div>
      <p className="muted">
        {r.minutes} phút × 5đ = {r.base}đ
        {r.bonus > 0 && ` · thưởng hoàn thành +${r.bonus}đ`}
        {r.group_bonus && ' · học nhóm ×1.1'}
      </p>
      {r.day && today && r.day < today && (
        <p className="small">Phiên này kết thúc ngày {r.day.slice(8, 10)}/{r.day.slice(5, 7)} nên điểm và streak được tính cho ngày đó, không cộng vào ví hôm nay.</p>
      )}
      {r.cap_reached && <p className="small">{r.day && today && r.day < today ? 'Ngày đó' : 'Hôm nay'} bạn đã học đủ 5 giờ được tính điểm. Nghỉ ngơi chút nhé!</p>}
      <button className="btn primary" onClick={onClose}>Tiếp tục</button>
      {confetti}
    </div>
  );
}
