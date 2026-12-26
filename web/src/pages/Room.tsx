import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, LogOut, Play } from 'lucide-react';
import { useApp } from '../lib/app';
import { rpc, supabase } from '../lib/supabase';
import { STUDY_LENGTHS } from '../lib/rules';
import type { StudySession } from '../lib/types';
import Chat, { type People } from '../components/Chat';
import StudyTimer, { StudyResultCard, type StudyResult } from '../components/StudyTimer';
import { Avatar, fmtClock, useNow, useToast } from '../components/ui';

type RoomRow = { id: string; name: string; code: string; session_start: string | null; session_minutes: number | null };

export default function Room() {
  const { roomId } = useParams();
  const { session, summary, refresh, clockOffset } = useApp();
  const nav = useNavigate();
  const me = session.user.id;
  const [room, setRoom] = useState<RoomRow | null>(null);
  const [people, setPeople] = useState<People>({});
  const [active, setActive] = useState<StudySession[]>([]);
  const [result, setResult] = useState<StudyResult | null>(null);
  const [missing, setMissing] = useState(false);
  const [toast, showToast] = useToast();
  const now = useNow() + clockOffset;

  const load = useCallback(async () => {
    const { data: r } = await supabase.from('study_rooms').select('id, name, code, session_start, session_minutes').eq('id', roomId!).maybeSingle();
    if (!r) return setMissing(true);
    setRoom(r as RoomRow);
    const { data: mem } = await supabase.rpc('room_people', { p_room: roomId! });
    setPeople(Object.fromEntries(((mem ?? []) as (People[string] & { user_id: string })[]).map((m) => [m.user_id, m])));
    const { data: ss } = await supabase.from('study_sessions').select('*').eq('room_id', roomId!).is('ended_at', null);
    setActive((ss ?? []) as StudySession[]);
  }, [roomId]);

  useEffect(() => {
    load();
    const ch = supabase.channel(`room:${roomId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'study_rooms', filter: `id=eq.${roomId}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'study_sessions', filter: `room_id=eq.${roomId}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_members', filter: `room_id=eq.${roomId}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [roomId, load]);

  if (missing) return <div className="card"><p>Không tìm thấy phòng hoặc bạn không còn ở trong phòng.</p><Link className="btn" to="/study" style={{ marginTop: 12 }}>Quay lại</Link></div>;
  if (!room) return <p className="muted">Đang tải phòng…</p>;

  const liveEnd = room.session_start ? new Date(room.session_start).getTime() + (room.session_minutes ?? 0) * 60_000 : 0;
  const live = liveEnd > now;
  const mine = summary?.open_session;
  const mineHere = mine && mine.room_id === room.id ? mine : null;

  async function start(min: number) {
    try {
      await rpc('start_study', { p_minutes: min, p_room: room!.id });
      await refresh();
      load();
    } catch (e) { showToast((e as Error).message); }
  }
  async function leave() {
    if (!confirm(mineHere ? 'Rời phòng sẽ dừng phiên học đang chạy. Dừng sớm vẫn được 5 điểm/phút, nhưng mất thưởng hoàn thành.' : 'Rời phòng học này?')) return;
    try {
      await rpc('leave_room', { p_room: room!.id });
      await refresh();
      nav('/study');
    } catch (e) { showToast((e as Error).message); }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/study" className="btn ghost sm" style={{ marginLeft: -14 }}><ArrowLeft size={16} aria-hidden="true" /> Học tập</Link>
          <h1>{room.name}</h1>
        </div>
        <div className="row wrap">
          <button className="btn sm" onClick={() => { navigator.clipboard.writeText(room.code); showToast('Đã chép mã phòng'); }}>
            <Copy size={16} aria-hidden="true" /> Mã: <b style={{ letterSpacing: 2 }}>{room.code}</b>
          </button>
          <button className="btn ghost sm" onClick={leave}><LogOut size={16} aria-hidden="true" /> Rời phòng</button>
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="stack" style={{ gap: 20 }}>
          {result ? (
            <StudyResultCard r={result} onClose={() => setResult(null)} />
          ) : mineHere ? (
            <StudyTimer session={mineHere} onDone={(r) => { setResult(r); load(); }} />
          ) : mine ? (
            <div className="card"><p>Bạn đang có một phiên học khác. Kết thúc phiên đó trước nhé.</p><Link className="btn" to="/study" style={{ marginTop: 12 }}>Đến phiên đang chạy</Link></div>
          ) : live ? (
            <div className="card tint-mint stack" style={{ textAlign: 'center', alignItems: 'center' }}>
              <h2>Phiên chung {room.session_minutes} phút đang chạy</h2>
              <div className="num" style={{ fontSize: '2.6rem' }}>còn {fmtClock((liveEnd - now) / 1000)}</div>
              <p className="small muted">Vào ngay để vẫn kịp trùng ≥ 80% thời gian với mọi người và nhận ×1.1.</p>
              <button className="btn mint" onClick={() => start(room.session_minutes!)}><Play size={18} aria-hidden="true" /> Vào học cùng</button>
            </div>
          ) : (
            <div className="card stack">
              <h2>Bắt đầu phiên chung</h2>
              <p className="small muted">Cả phòng sẽ thấy và có thể vào học cùng.</p>
              <div className="grid grid-4" style={{ gap: 10 }}>
                {STUDY_LENGTHS.map((m) => <button key={m} className="btn mint block" onClick={() => start(m)}>{m} phút</button>)}
              </div>
            </div>
          )}

          <div className="card stack">
            <h3>Thành viên ({Object.keys(people).length}/10)</h3>
            <ul className="stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 10 }}>
              {Object.entries(people).map(([uid, p]) => {
                const s = active.find((x) => x.user_id === uid);
                const left = s ? (new Date(s.started_at).getTime() + s.planned_min * 60_000 - now) / 1000 : 0;
                return (
                  <li key={uid} className="row between">
                    <span className="row"><Avatar id={uid} p={p} size={34} /><span className="name-tag">{p.display_name}</span>{uid === me && ' (bạn)'}</span>
                    {s && left > 0
                      ? <span className="chip" style={{ background: 'var(--mint)' }}>Đang học · {fmtClock(left)}</span>
                      : <span className="small muted">Đang nghỉ</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
        <Chat column="room_id" id={room.id} people={people} />
      </div>
      {toast}
    </>
  );
}
