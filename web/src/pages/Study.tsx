import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, DoorOpen, History, Lock, Plus, Users, XCircle } from 'lucide-react';
import { useApp } from '../lib/app';
import { rpc, supabase } from '../lib/supabase';
import { STUDY_BONUS, STUDY_LENGTHS } from '../lib/rules';
import StudyTimer, { StudyResultCard, type StudyResult } from '../components/StudyTimer';
import { fmtMin, useNow, useToast } from '../components/ui';

type RoomRow = { id: string; name: string; code: string; session_start: string | null; session_minutes: number | null };

export default function Study() {
  const { summary, refresh } = useApp();
  const [len, setLen] = useState(25);
  const [result, setResult] = useState<StudyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, showToast] = useToast();
  const open = summary?.open_session;

  async function start() {
    setBusy(true);
    try {
      await rpc('start_study', { p_minutes: len });
      await refresh();
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Học tập</h1>
          <p className="muted">Lock-in để kiếm điểm: 5 điểm mỗi phút, hoàn thành trọn phiên được thưởng thêm.</p>
        </div>
        {summary && <span className="chip" style={{ background: 'var(--mint)' }}>Hôm nay: {fmtMin(summary.today.study_seconds)} / 300 phút tính điểm</span>}
      </div>

      <div className="grid grid-2" style={{ flex: 1, gridAutoRows: 'auto' }}>
        <div className="stack" style={{ gap: 20 }}>
          {result ? (
            <StudyResultCard r={result} onClose={() => setResult(null)} />
          ) : open && open.room_id ? (
            <div className="card tint-mint stack">
              <h2>Bạn đang trong một phiên học nhóm</h2>
              <Link className="btn primary" to={`/study/room/${open.room_id}`}>Về phòng học</Link>
            </div>
          ) : open ? (
            <StudyTimer session={open} onDone={setResult} />
          ) : (
            <div className="card stack" style={{ gap: 18 }}>
              <h2 className="row"><Lock size={22} aria-hidden="true" /> Lock-in một mình</h2>
              <div className="grid grid-4" style={{ gap: 10 }} role="radiogroup" aria-label="Thời lượng">
                {STUDY_LENGTHS.map((m) => (
                  <button key={m} role="radio" aria-checked={len === m} className="btn block"
                    style={{ flexDirection: 'column', gap: 0, minHeight: 76, borderRadius: 18, background: len === m ? 'var(--mint)' : '#fff' }} onClick={() => setLen(m)}>
                    <span className="num" style={{ fontSize: '1.5rem' }}>{m}'</span>
                    <span className="small">{m * 5 + STUDY_BONUS[m]}đ</span>
                  </button>
                ))}
              </div>
              <p className="small muted">
                {len} phút × 5đ = {len * 5}đ{STUDY_BONUS[len] > 0 && ` + thưởng hoàn thành ${STUDY_BONUS[len]}đ`}. Học cùng bạn bè trong phòng được nhân ×1.1.
                Chỉ 5 giờ học đầu tiên mỗi ngày được tính điểm.
              </p>
              <button className="btn mint block" disabled={busy} onClick={start}>Bắt đầu {len} phút</button>
            </div>
          )}
          <RecentSessions />
        </div>
        <Rooms />
      </div>
      {toast}
    </>
  );
}

function Rooms() {
  const { session } = useApp();
  const nav = useNavigate();
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [toast, showToast] = useToast();
  const now = useNow(30_000);

  useEffect(() => {
    supabase.from('room_members').select('study_rooms(id, name, code, session_start, session_minutes)').eq('user_id', session.user.id)
      .then(({ data }) => setRooms((data ?? []).map((r) => (r as unknown as { study_rooms: RoomRow }).study_rooms)));
  }, [session.user.id]);

  async function create(e: FormEvent) {
    e.preventDefault();
    try { nav(`/study/room/${await rpc<string>('create_room', { p_name: name.trim() })}`); } catch (e2) { showToast((e2 as Error).message); }
  }
  async function join(e: FormEvent) {
    e.preventDefault();
    try { nav(`/study/room/${await rpc<string>('join_room', { p_code: code })}`); } catch (e2) { showToast((e2 as Error).message); }
  }

  const live = (r: RoomRow) => r.session_start && new Date(r.session_start).getTime() + (r.session_minutes ?? 0) * 60_000 > now;

  return (
    <div className="card tint-pink stack">
      <h2 className="row"><Users size={22} aria-hidden="true" /> Phòng học nhóm</h2>
      <p className="small muted">Tối đa 10 người, chat chữ. Cùng học trùng từ 80% thời gian và hoàn thành trọn phiên thì được ×1.1 điểm.</p>
      {rooms.length > 0 && (
        <ul className="stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 8 }}>
          {rooms.map((r) => (
            <li key={r.id}>
              <Link to={`/study/room/${r.id}`} className="btn block" style={{ justifyContent: 'space-between' }}>
                <span className="row"><DoorOpen size={18} aria-hidden="true" />{r.name}</span>
                {live(r) ? <span className="chip" style={{ background: 'var(--mint)' }}>Đang học</span> : <span className="small muted">#{r.code}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <form className="row" onSubmit={create}>
        <label className="sr-only" htmlFor="room-name">Tên phòng mới</label>
        <input id="room-name" className="input" required maxLength={40} placeholder="Tên phòng mới" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn pink" aria-label="Tạo phòng"><Plus size={18} aria-hidden="true" /> Tạo</button>
      </form>
      <form className="row" onSubmit={join}>
        <label className="sr-only" htmlFor="room-code">Mã phòng</label>
        <input id="room-code" className="input" required maxLength={6} placeholder="Nhập mã phòng (6 ký tự)" value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())} style={{ letterSpacing: 2 }} />
        <button className="btn">Vào</button>
      </form>
      <ol className="stack" style={{ marginTop: 'auto', paddingTop: 16, listStyle: 'none', padding: '16px 0 0', gap: 10 }}>
        <li className="small muted" style={{ fontWeight: 700 }}>Học nhóm hoạt động thế nào?</li>
        {['Tạo phòng và gửi mã 6 ký tự cho bạn bè.', 'Mọi người bấm Bắt đầu trong phòng, cùng chọn độ dài phiên.', 'Học trùng từ 80% thời gian và hoàn thành trọn phiên: điểm ×1.1.'].map((t, i) => (
          <li key={i} className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
            <span className="icon-chip num" style={{ background: '#fff', width: 30, height: 30, flexShrink: 0 }}>{i + 1}</span>
            <span className="small" style={{ paddingTop: 5 }}>{t}</span>
          </li>
        ))}
      </ol>
      {toast}
    </div>
  );
}

type Past = { id: string; planned_min: number; started_at: string; ended_at: string; completed: boolean; points: number; group_bonus: boolean; room_id: string | null };

function RecentSessions() {
  const { session, summary } = useApp();
  const [rows, setRows] = useState<Past[]>([]);
  const studied = summary?.today.study_seconds;
  const openId = summary?.open_session?.id; // phiên chốt muộn cộng vào ngày cũ, study_seconds hôm nay không đổi

  useEffect(() => {
    supabase.from('study_sessions').select('id, planned_min, started_at, ended_at, completed, points, group_bonus, room_id')
      .eq('user_id', session.user.id).not('ended_at', 'is', null).order('started_at', { ascending: false }).limit(6)
      .then(({ data }) => setRows((data ?? []) as Past[]));
  }, [session.user.id, studied, openId]);

  return (
    <div className="card stack" style={{ flex: 1 }}>
      <h2 className="row"><History size={22} aria-hidden="true" /> Phiên học gần đây</h2>
      {rows.length === 0 ? (
        <p className="empty small" style={{ margin: 'auto 0' }}>Chưa có phiên nào. Thử Lock-in 25 phút đầu tiên nhé!</p>
      ) : (
        <ul className="stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 8 }}>
          {rows.map((r) => {
            const mins = Math.min(r.planned_min, Math.floor((new Date(r.ended_at).getTime() - new Date(r.started_at).getTime()) / 60_000));
            return (
              <li key={r.id} className="row between" style={{ minHeight: 44, borderBottom: '1px dashed #D9D6E8', paddingBottom: 8 }}>
                <span className="row">
                  {r.completed ? <CheckCircle2 size={20} color="#047857" aria-label="Hoàn thành" /> : <XCircle size={20} color="var(--red)" aria-label="Dừng sớm" />}
                  <span>
                    <b>{mins}/{r.planned_min} phút</b>{r.room_id && <span className="small muted"> · học nhóm{r.group_bonus && ' ×1.1'}</span>}
                    <br /><span className="small muted">{new Date(r.started_at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' })}</span>
                  </span>
                </span>
                <span className="num">+{r.points}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
