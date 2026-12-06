import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Copy, Crown, Flame, LogOut, Users } from 'lucide-react';
import { useApp } from '../lib/app';
import { rpc } from '../lib/supabase';
import Chat, { type People } from '../components/Chat';
import { Avatar, Bar, CountUp, fmtPts, useToast } from '../components/ui';
import { STREAK_GOAL } from '../lib/rules';

type Member = { id: string; display_name: string; avatar_color: string; week_points: number; today_points: number; streak: number; top1_last_week: boolean };
type Overview = { group: { id: string; name: string; invite_code: string }; group_streak: number; members: Member[] } | null;

export default function Group() {
  const { session } = useApp();
  const [ov, setOv] = useState<Overview | undefined>(undefined);
  const [toast, showToast] = useToast();

  const load = useCallback(() => rpc<Overview>('group_overview').then(setOv), []);
  useEffect(() => {
    load();
    const id = window.setInterval(load, 60_000);
    return () => window.clearInterval(id);
  }, [load]);

  const people = useMemo<People>(() => Object.fromEntries((ov?.members ?? []).map((m) => [m.id, m])), [ov]);

  if (ov === undefined) return <p className="muted">Đang tải…</p>;
  if (ov === null) return <NoGroup onDone={load} />;

  async function leave() {
    if (!confirm('Rời nhóm? Bạn có thể vào lại bằng mã mời.')) return;
    await rpc('leave_group');
    load();
  }

  return (
    <>
      <div className="page-head">
        <div>
          <p className="muted">Nhóm của bạn</p>
          <h1>{ov.group.name}</h1>
        </div>
        <div className="row wrap">
          <span className="chip" style={{ background: 'var(--orange)' }}><Flame size={14} aria-hidden="true" /> Streak nhóm {ov.group_streak} ngày</span>
          <button className="btn sm" onClick={() => { navigator.clipboard.writeText(ov.group.invite_code); showToast('Đã chép mã mời'); }}>
            <Copy size={16} aria-hidden="true" /> Mã mời: <b style={{ letterSpacing: 2 }}>{ov.group.invite_code}</b>
          </button>
          <button className="btn ghost sm" onClick={leave}><LogOut size={16} aria-hidden="true" /> Rời nhóm</button>
        </div>
      </div>

      <div className="grid group-grid">
        <Chat column="group_id" id={ov.group.id} people={people} onStranger={load} />
        <div className="card tint-pink stack">
          <h2>Bảng xếp hạng tuần</h2>
          <p className="small muted">Tính từ thứ 2. Top 1 tuần trước được ×1.2 điểm Mini training (chỉ trên bảng xếp hạng).</p>
          <ol className="stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 10 }}>
            {ov.members.map((m, i) => (
              <li key={m.id} className="card row lift" style={{ padding: 12, boxShadow: 'var(--shadow-sm)', background: m.id === session.user.id ? 'var(--yellow-soft)' : '#fff' }}>
                <span className="num" style={{ width: 24, fontSize: '1.3rem' }}>{i + 1}</span>
                <Avatar name={m.display_name} color={m.avatar_color} size={36} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="row" style={{ gap: 6, fontWeight: 700 }}>
                    <span className="name-tag" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.display_name}</span>
                    {m.top1_last_week && <Crown size={16} color="#CA8A04" aria-label="Top 1 tuần trước" />}
                  </span>
                  <span className="small muted row" style={{ gap: 4 }}><Flame size={12} aria-hidden="true" /> {m.streak} ngày · hôm nay {fmtPts(m.today_points)}đ</span>
                </span>
                <span className="num" style={{ fontSize: '1.3rem' }}><CountUp value={m.week_points} /></span>
              </li>
            ))}
          </ol>
          <p className="small muted">{ov.members.length}/8 thành viên.</p>
          <div className="card stack" style={{ marginTop: 'auto', padding: 16, boxShadow: 'var(--shadow-sm)', gap: 10 }}>
            <div className="row between">
              <h3>Hôm nay</h3>
              <span className="chip">{ov.members.filter((m) => m.today_points >= STREAK_GOAL).length}/{ov.members.length} đạt {STREAK_GOAL}đ</span>
            </div>
            {ov.members.map((m) => (
              <div key={m.id} className="row" style={{ gap: 10 }}>
                <span className="small name-tag" style={{ width: 90, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.display_name}</span>
                <span style={{ flex: 1, ['--bar-h' as string]: '12px' }}><Bar value={m.today_points} max={STREAK_GOAL} color="var(--orange)" label={`Tiến độ hôm nay của ${m.display_name}`} /></span>
              </div>
            ))}
            <p className="small muted">Streak nhóm chỉ tăng khi mọi người đều đạt {STREAK_GOAL} điểm trong ngày.</p>
          </div>
        </div>
      </div>
      {toast}
    </>
  );
}

function NoGroup({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [toast, showToast] = useToast();

  async function act(e: FormEvent, fn: string, args: Record<string, string>) {
    e.preventDefault();
    try { await rpc(fn, args); onDone(); } catch (e2) { showToast((e2 as Error).message); }
  }

  return (
    <>
      <div className="page-head"><div><h1>Nhóm</h1><p className="muted">Cùng bạn bè giữ chuỗi, đua top và nhắc nhau bớt lướt.</p></div></div>
      <div className="grid grid-2">
        <form className="card tint-pink stack" onSubmit={(e) => act(e, 'create_group', { p_name: name.trim() })}>
          <h2 className="row"><Users size={22} aria-hidden="true" /> Tạo nhóm mới</h2>
          <p className="small muted">Tối đa 8 người. Mỗi người chỉ ở 1 nhóm.</p>
          <label className="field">Tên nhóm
            <input className="input" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Hội bớt lướt K48" />
          </label>
          <button className="btn pink">Tạo nhóm</button>
        </form>
        <form className="card stack" onSubmit={(e) => act(e, 'join_group', { p_code: code })}>
          <h2>Vào nhóm bằng mã mời</h2>
          <p className="small muted">Xin mã 6 ký tự từ bạn của bạn.</p>
          <label className="field">Mã mời
            <input className="input" required maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} style={{ letterSpacing: 3 }} />
          </label>
          <button className="btn primary">Vào nhóm</button>
        </form>
      </div>
      {toast}
    </>
  );
}
