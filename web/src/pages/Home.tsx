import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Award, BarChart3, ImageDown, BookOpen, Brain, CalendarDays, Coins, Flame, Hourglass, Plus, RotateCcw, Shuffle, Smartphone, Target, Timer, Trash2, TrendingUp, Trophy } from 'lucide-react';
import { useApp } from '../lib/app';
import { rpc, supabase } from '../lib/supabase';
import { conversionCost, STREAK_BADGES, STREAK_GOAL, TANK_MAX_MIN } from '../lib/rules';
import { Bar, CountUp, StatCard, fmtPts, useConfetti, useToast } from '../components/ui';
import WeekChart from '../components/WeekChart';
import StreakShare from '../components/StreakShare';
import { topicKind, topicLook } from '../lib/topics';

type Task = { id: number; body: string; done: boolean };

const SUGGESTIONS = ['Ôn bài 30 phút', 'Làm bài tập về nhà', 'Đọc sách 20 trang', 'Tập thể dục 15 phút', 'Ngủ trước 23h', 'Dọn góc học tập'];

export default function Home() {
  const { profile, summary } = useApp();
  const [toast, showToast] = useToast();
  const [confetti, fireConfetti] = useConfetti();
  const reached = !!summary && summary.today.points >= STREAK_GOAL;
  const day = summary?.today.day;

  // ăn mừng 1 lần/ngày khi vừa đạt mốc streak
  useEffect(() => {
    if (!reached || !day || localStorage.getItem('streak-celebrated') === day) return;
    localStorage.setItem('streak-celebrated', day);
    fireConfetti();
    showToast(`Đạt ${STREAK_GOAL} điểm, giữ streak thành công!`);
  }, [reached, day, fireConfetti, showToast]);

  if (!summary) return <p className="muted">Đang tải…</p>;
  const t = summary.today;
  const today = new Date(`${t.day}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' });

  return (
    <>
      <div className="page-head">
        <div>
          <h1><span className="greet">Xin chào,</span> <span className="username">{profile.display_name}</span></h1>
        </div>
        <div className="row wrap">
          <span className="chip"><CalendarDays size={14} aria-hidden="true" /> <span style={{ textTransform: 'capitalize' }}>{today}</span></span>
          {profile.goal && <span className="chip" style={{ background: 'var(--violet-soft)' }}><Target size={14} aria-hidden="true" /> {profile.goal}</span>}
        </div>
      </div>

      <div className="dash">
        <Tank showToast={showToast} />
        <StreakCard showToast={showToast} />

        <div className="a-s1"><StatCard tint="mint" icon={<BookOpen size={18} />} label="Đã học hôm nay" value={<><CountUp value={Math.floor(t.study_seconds / 60)} /><span className="small muted"> phút</span></>} /></div>
        <div className="a-s2"><StatCard tint="pink" icon={<Smartphone size={18} />} label="Đã lướt hôm nay" value={<><CountUp value={Math.floor(t.scroll_seconds / 60)} /><span className="small muted"> phút</span></>} /></div>
        <div className="a-s3"><StatCard tint="violet" icon={<TrendingUp size={18} />} label="Điểm tuần này" value={<CountUp value={summary.week_points} />} /></div>
        <div className="a-s4"><StatCard tint="sky" icon={<Hourglass size={18} />} label="Còn được đổi hôm nay" value={<><CountUp value={Math.max(0, profile.daily_limit_min - t.minutes_converted)} /><span className="small muted"> / {profile.daily_limit_min} phút</span></>} /></div>

        <DailyTasks />
        <section className="card a-chart" style={{ gap: 4 }} aria-labelledby="chart-h">
          <h2 id="chart-h" className="row"><BarChart3 size={22} color="var(--violet)" aria-hidden="true" /> Điểm 7 ngày qua</h2>
          <p className="small muted">Mỗi ngày đạt {STREAK_GOAL} điểm là giữ được streak.</p>
          <WeekChart history={summary.history} height={140} />
        </section>
        <QuickStart showToast={showToast} />
      </div>
      {toast}
      {confetti}
    </>
  );
}

/** Bình thời gian + ví + đổi điểm: thẻ chính của trang. */
function Tank({ showToast }: { showToast: (m: string) => void }) {
  const { profile, summary, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const t = summary!.today;
  const tankMin = Math.floor(t.tank_seconds / 60);
  const tankLeftMin = TANK_MAX_MIN - Math.ceil(t.tank_seconds / 60);
  const limitLeft = profile.daily_limit_min - t.minutes_converted;

  async function convert(n: number) {
    setBusy(true);
    try {
      const r = await rpc<{ cost: number }>('convert_points', { p_minutes: n });
      await refresh();
      showToast(`Đã đổi ${r.cost} điểm lấy ${n} phút lướt.`);
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card tint-sky a-hero" style={{ gap: 16, justifyContent: 'space-between' }} aria-labelledby="tank-h">
      <div className="row between wrap" style={{ alignItems: 'flex-start' }}>
        <div>
          <h2 id="tank-h" className="row"><Hourglass size={22} color="#0284c7" aria-hidden="true" /> Bình thời gian</h2>
          <div className="row" style={{ alignItems: 'baseline', gap: 8, marginTop: 6 }}>
            <span className="num" style={{ fontSize: 'clamp(2.6rem, 4vw, 3.6rem)', lineHeight: 1 }}><CountUp value={tankMin} /></span>
            <span className="muted" style={{ fontWeight: 600 }}>/ {TANK_MAX_MIN} phút lướt có sẵn</span>
          </div>
        </div>
        <div className="card tint-yellow" style={{ padding: '12px 18px', boxShadow: 'var(--shadow-sm)', minWidth: 160 }}>
          <div className="stat-label"><Coins size={16} aria-hidden="true" /> Ví điểm</div>
          <div className="num" style={{ fontSize: '2rem', lineHeight: 1.1 }}><CountUp value={t.wallet} /></div>
        </div>
      </div>

      <div style={{ ['--bar-h' as string]: '34px' }}>
        <Bar value={t.tank_seconds} max={TANK_MAX_MIN * 60} color="var(--sky)" label="Bình thời gian" />
        <div className="row between small muted" style={{ marginTop: 6 }} aria-hidden="true">
          {[0, 15, 30, 45].map((m) => <span key={m}>{m}'</span>)}
        </div>
      </div>

      <div className="grid grid-3 keep-cols" style={{ gap: 12 }}>
        {[5, 10, 20].map((n) => {
          const cost = conversionCost(t.minutes_converted, n);
          const ok = cost <= t.wallet && n <= tankLeftMin && n <= limitLeft;
          return (
            <button key={n} className="btn block lift" style={{ flexDirection: 'column', gap: 0, minHeight: 64, borderRadius: 18, padding: '0 6px' }} disabled={!ok || busy} onClick={() => convert(n)}>
              <span className="num" style={{ fontSize: 'clamp(0.9rem, 4.4vw, 1.4rem)', whiteSpace: 'nowrap' }}>+{n} phút</span>
              <span className="small muted" style={{ fontSize: 'clamp(0.72rem, 3.4vw, 0.85rem)' }}>{fmtPts(cost)} điểm</span>
            </button>
          );
        })}
      </div>
      <p className="small muted">
        {limitLeft <= 0
          ? <span className="error">Bạn đã đổi đủ hạn mức {profile.daily_limit_min} phút hôm nay.</span>
          : 'Giá tăng theo số phút đã đổi trong ngày: phút 1–15 là 60đ, 16–30 là 80đ, từ 31 là 100đ. Ví và bình về 0 lúc 00:00.'}
      </p>
    </section>
  );
}

function StreakCard({ showToast }: { showToast: (m: string) => void }) {
  const { profile, summary, refresh } = useApp();
  const [sharing, setSharing] = useState(false);
  const s = summary!;
  const t = s.today;
  const next = STREAK_BADGES.find((d) => d > s.streak);

  async function restore() {
    try {
      await rpc('restore_streak');
      await refresh();
      showToast('Đã khôi phục streak hôm qua!');
    } catch (e) {
      showToast((e as Error).message);
    }
  }

  return (
    <section className="card tint-orange a-streak" style={{ gap: 14, justifyContent: 'space-between' }} aria-labelledby="streak-h">
      <div className="row between wrap">
        <h2 id="streak-h" className="row"><Flame size={22} color="var(--orange)" aria-hidden="true" /> Streak</h2>
        <div className="row wrap" style={{ gap: 8 }}>
          <span className="chip"><Trophy size={14} aria-hidden="true" /> Kỷ lục {s.best_streak} ngày</span>
          <button className="btn sm" onClick={() => setSharing(true)}><ImageDown size={16} aria-hidden="true" /> Lưu ảnh</button>
        </div>
      </div>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <span key={s.streak} className="num pulse" style={{ fontSize: '3.2rem', lineHeight: 1, display: 'inline-block' }}>{s.streak}</span>
        <span className="muted">ngày liên tiếp</span>
      </div>
      <div>
        <div className="row between small" style={{ marginBottom: 6 }}>
          <span style={{ fontWeight: 600 }}>Hôm nay: <CountUp value={t.points} /> / {STREAK_GOAL} điểm</span>
          <span className="muted">{t.points >= STREAK_GOAL || t.restored ? 'Đã giữ streak' : `còn ${STREAK_GOAL - t.points}`}</span>
        </div>
        <Bar value={t.points} max={STREAK_GOAL} color="var(--orange)" label="Tiến độ giữ streak" />
      </div>
      {next && (
        <p className="row small" style={{ gap: 8 }}>
          <Award size={18} color="var(--orange)" aria-hidden="true" />
          Huy hiệu tiếp theo: <b>{next} ngày</b> <span className="muted">(còn {next - s.streak} ngày)</span>
        </p>
      )}
      {s.can_restore && (
        <button className="btn yellow" onClick={restore}>
          <RotateCcw size={18} aria-hidden="true" /> Khôi phục hôm qua (còn {s.restores_left} lượt)
        </button>
      )}
      {sharing && <StreakShare name={profile.display_name} streak={s.streak} best={s.best_streak} weekPoints={s.week_points} onClose={() => setSharing(false)} />}
    </section>
  );
}

function QuickStart({ showToast }: { showToast: (m: string) => void }) {
  const { profile, topics, summary, refresh } = useApp();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const mine = topics.filter((x) => profile.interests.includes(x.slug)).slice(0, 4);

  async function play(slug: string) {
    setBusy(true);
    try { nav(`/training/${await rpc<string>('start_round', { p_topic: slug })}`); }
    catch (e) { showToast((e as Error).message); setBusy(false); }
  }
  async function study(min: number) {
    setBusy(true);
    try { await rpc('start_study', { p_minutes: min }); await refresh(); nav('/study'); }
    catch (e) { showToast((e as Error).message); setBusy(false); }
  }

  return (
    <section className="card a-quick" style={{ gap: 16 }} aria-labelledby="quick-h">
      <h2 id="quick-h">Bắt đầu nhanh</h2>
      <div className="stack" style={{ gap: 10, flex: 1 }}>
        <span className="stat-label"><Brain size={16} aria-hidden="true" /> Mini training · kiếm điểm trong 2 phút</span>
        <div className="grid grid-2" style={{ gap: 10, flex: 1, gridAutoRows: 'minmax(72px, 1fr)' }}>
          {mine.map((x) => {
            const [Icon, tint] = topicLook(x.slug);
            return (
              <button key={x.slug} className="btn block lift" disabled={busy} onClick={() => play(x.slug)}
                style={{ borderRadius: 16, height: '100%', whiteSpace: 'normal', justifyContent: 'flex-start', textAlign: 'left', gap: 12, padding: '10px 14px', background: `var(--${tint}-soft)` }}>
                <span className="icon-chip" style={{ background: `var(--${tint})`, width: 40, height: 40, flexShrink: 0 }}><Icon size={20} aria-hidden="true" /></span>
                <span>{x.name}<br /><span className="small muted" style={{ fontWeight: 500 }}>{topicKind(x)}</span></span>
              </button>
            );
          })}
          <button className="btn primary block lift" style={{ borderRadius: 16, height: '100%', justifyContent: 'flex-start', textAlign: 'left', whiteSpace: 'normal', gap: 12, padding: '10px 14px' }} disabled={busy} onClick={() => play('random')}>
            <span className="icon-chip" style={{ background: '#fff', color: 'var(--violet)', width: 40, height: 40, flexShrink: 0 }}><Shuffle size={20} aria-hidden="true" /></span>
            <span>Ngẫu nhiên<br /><span className="small" style={{ fontWeight: 500, opacity: 0.85 }}>Trộn chủ đề bạn thích</span></span>
          </button>
        </div>
      </div>
      <div className="stack" style={{ gap: 10 }}>
        <span className="stat-label"><Timer size={16} aria-hidden="true" /> Lock-in học · 5 điểm/phút</span>
        {summary?.open_session ? (
          <Link to={summary.open_session.room_id ? `/study/room/${summary.open_session.room_id}` : '/study'} className="btn mint block">Đang có phiên học, vào tiếp</Link>
        ) : (
          <div className="grid grid-3 keep-cols" style={{ gap: 10 }}>
            {[25, 35, 45].map((m) => (
              <button key={m} className="btn mint block lift" style={{ borderRadius: 16 }} disabled={busy} onClick={() => study(m)}>{m} phút</button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function DailyTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [body, setBody] = useState('');
  const { summary } = useApp();
  const day = summary?.today.day;

  useEffect(() => {
    if (!day) return;
    supabase.from('daily_tasks').select('id, body, done').eq('day', day).order('id')
      .then(({ data }) => setTasks((data ?? []) as Task[]));
  }, [day]);

  async function addText(text: string) {
    const { data } = await supabase.from('daily_tasks').insert({ body: text }).select('id, body, done').single();
    if (data) setTasks((xs) => [...xs, data as Task]);
  }
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBody('');
    await addText(body.trim());
  }
  const ideas = SUGGESTIONS.filter((x) => !tasks.some((t) => t.body === x));
  async function toggle(task: Task) {
    setTasks((xs) => xs.map((x) => (x.id === task.id ? { ...x, done: !x.done } : x)));
    await supabase.from('daily_tasks').update({ done: !task.done }).eq('id', task.id);
  }
  async function remove(id: number) {
    setTasks((xs) => xs.filter((x) => x.id !== id));
    await supabase.from('daily_tasks').delete().eq('id', id);
  }

  const done = tasks.filter((x) => x.done).length;
  return (
    <section className="card a-tasks" style={{ gap: 12 }} aria-labelledby="tasks-h">
      <div className="row between">
        <h2 id="tasks-h">Việc hôm nay</h2>
        <span className="chip">{done}/{tasks.length} xong</span>
      </div>
      {tasks.length > 0 && <Bar value={done} max={tasks.length} color="var(--violet)" label="Tiến độ việc hôm nay" />}
      <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 6, flex: 1, overflowY: 'auto' }}>
        {tasks.length === 0 && (
          <li className="empty small" style={{ margin: 'auto 0' }}>Ghi ra 1–3 việc chính trong ngày. App sẽ nhắc lại khi bạn định lướt quá đà.</li>
        )}
        {tasks.map((x) => (
          <li key={`${x.id}-${x.done}`} className={`row between${x.done ? ' pop' : ''}`} style={{ minHeight: 44 }}>
            <label className="row" style={{ cursor: 'pointer', flex: 1 }}>
              <input type="checkbox" checked={x.done} onChange={() => toggle(x)} style={{ width: 22, height: 22, accentColor: 'var(--violet)' }} />
              <span style={{ textDecoration: x.done ? 'line-through' : undefined, color: x.done ? 'var(--muted)' : undefined }}>{x.body}</span>
            </label>
            <button className="btn ghost icon-btn" aria-label={`Xoá việc ${x.body}`} onClick={() => remove(x.id)}><Trash2 size={18} /></button>
          </li>
        ))}
      </ul>
      {tasks.length < 5 && ideas.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <span className="small muted">Gợi ý, bấm để thêm:</span>
          <div className="row wrap" style={{ gap: 8 }}>
            {ideas.slice(0, 4).map((x) => (
              <button key={x} type="button" className="chip lift" style={{ background: 'var(--violet-soft)' }} onClick={() => addText(x)}>
                <Plus size={14} aria-hidden="true" /> {x}
              </button>
            ))}
          </div>
        </div>
      )}
      <form className="row" onSubmit={add}>
        <label className="sr-only" htmlFor="task">Việc mới</label>
        <input id="task" className="input" maxLength={120} placeholder="VD: Làm xong bài tập Toán" value={body} onChange={(e) => setBody(e.target.value)} />
        <button className="btn primary icon-btn" aria-label="Thêm việc"><Plus size={20} /></button>
      </form>
    </section>
  );
}
