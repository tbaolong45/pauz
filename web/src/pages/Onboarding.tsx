import { useState, type FormEvent } from 'react';
import { useApp } from '../lib/app';
import { errorText } from '../lib/supabase';

export const AVATAR_COLORS = ['#6C47FF', '#FF5FA2', '#FF8A1F', '#0EA5E9', '#16A34A', '#E11D48'];

export default function Onboarding() {
  const { profile, topics, saveProfile } = useApp();
  const [name, setName] = useState(profile.display_name);
  const [color, setColor] = useState(profile.avatar_color);
  const [under16, setUnder16] = useState(false);
  const [consent, setConsent] = useState(false);
  const [limit, setLimit] = useState(45);
  const [interests, setInterests] = useState<string[]>([]);
  const [goal, setGoal] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const toggle = (slug: string) =>
    setInterests((xs) => (xs.includes(slug) ? xs.filter((x) => x !== slug) : [...xs, slug]));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (interests.length === 0) return setErr('Chọn ít nhất 1 chủ đề bạn thích.');
    if (under16 && !consent) return setErr('Bạn dưới 16 tuổi cần có sự đồng ý của phụ huynh.');
    setBusy(true);
    try {
      await saveProfile({
        display_name: name.trim(), avatar_color: color, under16, parent_consent: consent,
        daily_limit_min: limit, interests, goal: goal.trim() || null, onboarded: true,
      });
    } catch (e2) {
      setErr(errorText(e2));
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <form className="card stack" style={{ width: 'min(640px, 100%)', padding: 32, gap: 20 }} onSubmit={submit}>
        <div>
          <h1>Bắt đầu nào!</h1>
          <p className="muted">Mất chưa tới 1 phút. Bạn đổi lại được trong Hồ sơ bất cứ lúc nào.</p>
        </div>

        <label className="field">Tên hiển thị
          <input className="input" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ marginBottom: 6 }}>Màu avatar</legend>
          <div className="row wrap">
            {AVATAR_COLORS.map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} aria-label={`Màu ${c}`} aria-pressed={color === c}
                style={{ width: 44, height: 44, borderRadius: '50%', background: c, cursor: 'pointer',
                  border: color === c ? '4px solid var(--ink)' : 'var(--line)' }} />
            ))}
          </div>
        </fieldset>

        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ marginBottom: 6 }}>Độ tuổi</legend>
          <div className="row wrap">
            <button type="button" className={`chip${!under16 ? ' on' : ''}`} onClick={() => setUnder16(false)}>Từ 16 tuổi</button>
            <button type="button" className={`chip${under16 ? ' on' : ''}`} onClick={() => setUnder16(true)}>Dưới 16 tuổi</button>
          </div>
          {under16 && (
            <label className="row small" style={{ fontWeight: 500, marginTop: 8 }}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 20, height: 20 }} />
              Phụ huynh của mình đã biết và đồng ý cho mình dùng app.
            </label>
          )}
        </fieldset>

        <label className="field">Hạn mức lướt mạng xã hội mỗi ngày: <span className="num" style={{ fontSize: '1.4rem' }}>{limit} phút</span>
          <input type="range" min={15} max={90} step={5} value={limit} onChange={(e) => setLimit(+e.target.value)} />
          <span className="hint">Mặc định 45 phút, tối đa 90 phút. Bình thời gian chứa tối đa 45 phút cùng lúc.</span>
        </label>

        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ marginBottom: 6 }}>Chủ đề bạn thích (cho Mini training)</legend>
          <div className="row wrap">
            {topics.map((t) => (
              <button type="button" key={t.slug} className={`chip${interests.includes(t.slug) ? ' on' : ''}`}
                aria-pressed={interests.includes(t.slug)} onClick={() => toggle(t.slug)}>{t.name}</button>
            ))}
          </div>
        </fieldset>

        <label className="field">Mục tiêu của bạn khi dùng app <span className="hint">(không bắt buộc)</span>
          <input className="input" maxLength={200} placeholder="VD: Ôn thi IELTS, ngủ trước 23h…" value={goal} onChange={(e) => setGoal(e.target.value)} />
        </label>

        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? 'Đang lưu…' : 'Vào app'}</button>
      </form>
    </div>
  );
}
