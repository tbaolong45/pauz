import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CircleHelp, ImageDown, Flame, LogOut, RotateCcw, Trophy } from 'lucide-react';
import { useApp } from '../lib/app';
import { errorText, supabase } from '../lib/supabase';
import { STREAK_BADGES } from '../lib/rules';
import { AVATAR_COLORS } from './Onboarding';
import { Avatar, fmtPts, useToast } from '../components/ui';
import WeekChart from '../components/WeekChart';
import StreakShare from '../components/StreakShare';

export default function Profile() {
  const { profile, summary, topics, saveProfile } = useApp();
  const [name, setName] = useState(profile.display_name);
  const [color, setColor] = useState(profile.avatar_color);
  const [limit, setLimit] = useState(profile.daily_limit_min);
  const [interests, setInterests] = useState(profile.interests);
  const [goal, setGoal] = useState(profile.goal ?? '');
  const [toast, showToast] = useToast();
  const [sharing, setSharing] = useState(false);

  async function save() {
    if (!interests.length) return showToast('Chọn ít nhất 1 chủ đề.');
    try {
      await saveProfile({ display_name: name.trim(), avatar_color: color, daily_limit_min: limit, interests, goal: goal.trim() || null });
      showToast('Đã lưu hồ sơ');
    } catch (e) { showToast(errorText(e)); }
  }

  return (
    <>
      <div className="page-head">
        <div className="row">
          <Avatar name={profile.display_name} color={profile.avatar_color} size={64} />
          <div><h1><span className="username">{profile.display_name}</span></h1><p className="muted">{profile.goal ?? 'Chưa đặt mục tiêu'}</p></div>
        </div>
        <div className="row wrap">
          <Link className="btn ghost sm" to="/faq"><CircleHelp size={16} aria-hidden="true" /> Câu hỏi thường gặp</Link>
          <button className="btn ghost sm" onClick={() => supabase.auth.signOut()}><LogOut size={16} aria-hidden="true" /> Đăng xuất</button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-4" style={{ marginBottom: 20 }}>
          <div className="card tint-orange"><div className="stat-label"><Flame size={18} aria-hidden="true" /> Streak</div><div className="stat-value">{summary.streak} ngày</div></div>
          <div className="card tint-yellow"><div className="stat-label"><Trophy size={18} aria-hidden="true" /> Kỷ lục</div><div className="stat-value">{summary.best_streak} ngày</div></div>
          <div className="card tint-violet"><div className="stat-label"><Award size={18} aria-hidden="true" /> Điểm tuần này</div><div className="stat-value">{fmtPts(summary.week_points)}</div></div>
          <div className="card tint-sky"><div className="stat-label"><RotateCcw size={18} aria-hidden="true" /> Lượt khôi phục</div><div className="stat-value">{summary.restores_left}/4</div></div>
        </div>
      )}

      <div className="grid grid-2" style={{ flex: 1 }}>
        <div className="stack" style={{ gap: 20 }}>
          {summary && <div className="card stack" style={{ flex: 1 }}><h2>Điểm 7 ngày qua</h2><WeekChart history={summary.history} /></div>}
          <div className="card stack">
            <div className="row between">
              <h2>Huy hiệu streak</h2>
              <button className="btn sm" onClick={() => setSharing(true)} disabled={!summary}><ImageDown size={16} aria-hidden="true" /> Lưu ảnh thành tích</button>
            </div>
            <div className="row wrap" style={{ justifyContent: 'space-between' }}>
              {STREAK_BADGES.map((d) => {
                const on = (summary?.best_streak ?? 0) >= d;
                return (
                  <div key={d} className="stack" style={{ alignItems: 'center', gap: 4, width: 72, opacity: on ? 1 : 0.4 }} title={on ? 'Đã mở khoá' : 'Chưa mở khoá'}>
                    <span className="icon-chip" style={{ width: 56, height: 56, borderRadius: '50%', background: on ? 'var(--orange)' : '#fff' }}>
                      <Flame size={26} aria-hidden="true" />
                    </span>
                    <span className="small" style={{ fontWeight: 700 }}>{d} ngày</span>
                    <span className="sr-only">{on ? 'đã mở khoá' : 'chưa mở khoá'}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="card stack" style={{ gap: 18 }}>
          <h2>Cài đặt</h2>
          <label className="field">Tên hiển thị
            <input className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ marginBottom: 6 }}>Màu avatar</legend>
            <div className="row wrap">
              {AVATAR_COLORS.map((c) => (
                <button type="button" key={c} onClick={() => setColor(c)} aria-label={`Màu ${c}`} aria-pressed={color === c}
                  style={{ width: 44, height: 44, borderRadius: '50%', background: c, cursor: 'pointer', border: color === c ? '4px solid var(--ink)' : 'var(--line)' }} />
              ))}
            </div>
          </fieldset>
          <label className="field">Hạn mức lướt mỗi ngày: <span className="num" style={{ fontSize: '1.3rem' }}>{limit} phút</span>
            <input type="range" min={15} max={90} step={5} value={limit} onChange={(e) => setLimit(+e.target.value)} />
          </label>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ marginBottom: 6 }}>Chủ đề quan tâm</legend>
            <div className="row wrap">
              {topics.map((t) => (
                <button type="button" key={t.slug} className={`chip${interests.includes(t.slug) ? ' on' : ''}`} aria-pressed={interests.includes(t.slug)}
                  onClick={() => setInterests((xs) => (xs.includes(t.slug) ? xs.filter((x) => x !== t.slug) : [...xs, t.slug]))}>{t.name}</button>
              ))}
            </div>
          </fieldset>
          <label className="field">Mục tiêu
            <input className="input" maxLength={200} value={goal} onChange={(e) => setGoal(e.target.value)} />
          </label>
          <button className="btn primary" style={{ marginTop: 'auto' }} onClick={save}>Lưu thay đổi</button>
        </div>
      </div>
      {sharing && summary && <StreakShare name={profile.display_name} streak={summary.streak} best={summary.best_streak} weekPoints={summary.week_points} onClose={() => setSharing(false)} />}
      {toast}
    </>
  );
}
