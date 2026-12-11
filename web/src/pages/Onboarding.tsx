import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Bell, Check, Handshake, Puzzle, ShieldCheck, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../lib/app';
import { errorText } from '../lib/supabase';
import { EXT_STORE, useExtension } from '../lib/extension';
import type { Profile } from '../lib/types';
import AvatarPicker from '../components/AvatarPicker';

const PLEDGES = [
  'Mình dùng mạng xã hội có chủ đích, không lướt vô thức.',
  'Khi bình thời gian cạn, mình học hoặc chơi Mini training để nạp thêm, không tìm cách lách.',
  'Nếu bỏ cuộc, mình ghi rõ lý do và chấp nhận để nhóm bạn biết.',
  'Muốn tắt chặn hoặc gỡ extension, mình xin mã duyệt 6 số từ một bạn trong nhóm (hoặc chờ 24 giờ).',
];

type Step = 'info' | 'commit' | 'perms';

/** Lần đầu vào app: thông tin cơ bản → cam kết → cấp quyền hạn chế. Người dùng cũ chưa cam kết bắt đầu từ bước cam kết. */
export default function Onboarding() {
  const { profile, saveProfile } = useApp();
  const steps: Step[] = profile.onboarded ? ['commit', 'perms'] : ['info', 'commit', 'perms'];
  // đã ký cam kết nhưng chưa xong (vd. vừa đi cài extension rồi quay lại): vào thẳng bước quyền
  const [step, setStep] = useState<Step>(!profile.onboarded && profile.committed_at ? 'perms' : steps[0]);
  const [info, setInfo] = useState<Partial<Profile>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const n = steps.indexOf(step) + 1;

  async function finish() {
    setBusy(true);
    try {
      await saveProfile({ ...info, onboarded: true, committed_at: profile.committed_at ?? new Date().toISOString() });
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }

  // Người mới: lưu thông tin + cam kết ngay khi ký, để rời trang (đi cài extension) rồi quay lại vẫn ở bước 3.
  // Người cũ (đã onboarded) chỉ lưu ở bước cuối, nếu không cổng vào app mở ngay và bỏ qua bước quyền.
  async function signed() {
    if (profile.onboarded) return setStep('perms');
    setBusy(true);
    try {
      await saveProfile({ ...info, committed_at: new Date().toISOString() });
      setStep('perms');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <div className="card stack" style={{ width: 'min(680px, 100%)', padding: 32, gap: 20 }}>
        <div className="stack" style={{ gap: 8 }}>
          <span className="small muted" style={{ fontWeight: 700 }}>Bước {n}/{steps.length}</span>
          <div className="bar" style={{ ['--bar-h' as string]: '10px' }} aria-hidden="true">
            <span style={{ width: `${(n / steps.length) * 100}%`, background: 'var(--violet)' }} />
          </div>
        </div>
        {step === 'info' && <InfoStep onNext={(p) => { setInfo(p); setStep('commit'); }} />}
        {step === 'commit' && <CommitStep onNext={signed} />}
        {step === 'perms' && <PermsStep busy={busy} onDone={finish} />}
        {err && <p className="error" role="alert">{err}</p>}
      </div>
    </div>
  );
}

function InfoStep({ onNext }: { onNext: (p: Partial<Profile>) => void }) {
  const { profile, topics } = useApp();
  const [name, setName] = useState(profile.display_name);
  const [color, setColor] = useState(profile.avatar_color);
  const [icon, setIcon] = useState(profile.avatar_icon);
  const [under16, setUnder16] = useState(false);
  const [consent, setConsent] = useState(false);
  const [limit, setLimit] = useState(45);
  const [interests, setInterests] = useState<string[]>([]);
  const [goal, setGoal] = useState('');
  const [err, setErr] = useState('');

  const toggle = (slug: string) =>
    setInterests((xs) => (xs.includes(slug) ? xs.filter((x) => x !== slug) : [...xs, slug]));

  function submit(e: FormEvent) {
    e.preventDefault();
    if (interests.length === 0) return setErr('Chọn ít nhất 1 chủ đề bạn thích.');
    if (under16 && !consent) return setErr('Bạn dưới 16 tuổi cần có sự đồng ý của phụ huynh.');
    onNext({ display_name: name.trim(), avatar_color: color, avatar_icon: icon, under16, parent_consent: consent,
      daily_limit_min: limit, interests, goal: goal.trim() || null });
  }

  return (
    <form className="stack" style={{ gap: 20 }} onSubmit={submit}>
      <div>
        <h1>Bắt đầu nào!</h1>
        <p className="muted">Mất chưa tới 1 phút. Bạn đổi lại được trong Hồ sơ bất cứ lúc nào.</p>
      </div>

      <label className="field">Tên hiển thị
        <input className="input" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </label>

      <AvatarPicker name={name} color={color} icon={icon} onColor={setColor} onIcon={setIcon} />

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
      <button className="btn primary block">Tiếp tục</button>
    </form>
  );
}

function CommitStep({ onNext }: { onNext: () => void }) {
  const { profile } = useApp();
  const [checked, setChecked] = useState<boolean[]>(PLEDGES.map(() => false));
  const all = checked.every(Boolean);
  return (
    <div className="stack" style={{ gap: 18 }}>
      <div>
        <h1 className="row"><Handshake size={30} color="var(--violet)" aria-hidden="true" /> Lời cam kết</h1>
        <p className="muted">Pauz chỉ hiệu quả khi chính bạn muốn thay đổi. Đọc và tick từng điều bạn đồng ý.</p>
      </div>
      <ul className="stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 10 }}>
        {PLEDGES.map((p, i) => (
          <li key={p}>
            <label className="card row" style={{ padding: '12px 16px', boxShadow: 'none', cursor: 'pointer', alignItems: 'flex-start',
              background: checked[i] ? 'var(--violet-soft)' : '#fff' }}>
              <input type="checkbox" checked={checked[i]} onChange={(e) => setChecked((c) => c.map((x, j) => (j === i ? e.target.checked : x)))}
                style={{ width: 22, height: 22, marginTop: 2, accentColor: 'var(--violet)', flexShrink: 0 }} />
              <span>{p}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="small muted">Ký tên: <span className="username">{profile.display_name}</span></p>
      <HoldButton disabled={!all} onDone={onNext} />
      {!all && <p className="hint" style={{ textAlign: 'center' }}>Tick đủ {PLEDGES.length} điều để mở nút cam kết.</p>}
    </div>
  );
}

/** Nút nhấn giữ 1,5 giây (chuột, cảm ứng hoặc giữ Space/Enter) để cam kết có ý thức, không bấm nhầm. */
function HoldButton({ disabled, onDone }: { disabled: boolean; onDone: () => void }) {
  const [p, setP] = useState(0);
  const raf = useRef(0);
  const begin = () => {
    if (disabled) return;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1500);
      setP(k);
      if (k < 1) raf.current = requestAnimationFrame(tick);
      else onDone();
    };
    raf.current = requestAnimationFrame(tick);
  };
  const stop = () => { cancelAnimationFrame(raf.current); setP((x) => (x >= 1 ? 1 : 0)); };
  return (
    <button type="button" className="btn primary block hold" disabled={disabled}
      onPointerDown={begin} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); begin(); } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') stop(); }}>
      <i style={{ width: `${p * 100}%` }} aria-hidden="true" />
      <span style={{ position: 'relative' }}>{p > 0 ? 'Giữ tiếp…' : 'Nhấn giữ để cam kết'}</span>
    </button>
  );
}

function PermsStep({ busy, onDone }: { busy: boolean; onDone: () => void }) {
  const ext = useExtension();
  const [notif, setNotif] = useState(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  const ok = (t: string) => <span className="chip" style={{ background: 'var(--mint)' }}><Check size={14} aria-hidden="true" /> {t}</span>;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div>
        <h1 className="row"><ShieldCheck size={30} color="#047857" aria-hidden="true" /> Cấp quyền hạn chế</h1>
        <p className="muted">Pauz chỉ xin đúng những quyền cần để nhắc và chặn. Bạn cấp sau cũng được.</p>
      </div>

      <Perm icon={<Puzzle size={20} />} tint="violet" title="Extension trên máy tính" status={ext ? ok('Đã kết nối') : null}
        uses="Đọc địa chỉ trang khi bạn mở TikTok, Facebook, Instagram, YouTube để tính giờ lướt và hiện màn hình nhắc trên 4 trang đó."
        never="Đọc nội dung, tin nhắn, mật khẩu hay bất kỳ trang web nào khác.">
        {!ext && <>
          <ol className="stack small" style={{ margin: '4px 0 12px', paddingLeft: 20, gap: 4 }}>
            <li>Bấm <b>Cài từ Chrome Web Store</b> bên dưới.</li>
            <li>Trên trang Store, bấm <b>Thêm vào Chrome</b> rồi <b>Thêm tiện ích</b>.</li>
            <li>Pauz <b>tự mở lại bước này</b> và đăng nhập extension bằng tài khoản của bạn.</li>
          </ol>
          <a className="btn sm primary" href={EXT_STORE}><Puzzle size={16} aria-hidden="true" /> Cài từ Chrome Web Store</a>
          <p className="small muted" style={{ marginTop: 10 }}>Dùng được trên Chrome, Cốc Cốc, Brave và Edge. <Link to="/extension">Cài thủ công</Link> nếu không vào được Store. <i>Bạn cũng có thể cài sau trong mục Extension.</i></p>
        </>}
      </Perm>

      <Perm icon={<Bell size={20} />} tint="yellow" title="Thông báo"
        status={notif === 'granted' ? ok('Đã cho phép') : notif === 'denied' ? <span className="chip">Đã từ chối</span> : null}
        uses="Báo khi hết phiên học." never="Gửi quảng cáo.">
        {notif === 'default' && (
          <button className="btn sm" onClick={async () => setNotif(await Notification.requestPermission())}>Cho phép thông báo</button>
        )}
      </Perm>

      <Perm icon={<Smartphone size={20} />} tint="sky" title="Android (sắp có)" status={<span className="chip">Bản sau</span>}
        uses="Trợ năng và Quyền xem dữ liệu sử dụng để chặn Newsfeed, Reels, Shorts trong app."
        never="Đọc tin nhắn, danh bạ, ảnh, camera hay micro." />

      <button className="btn primary block" disabled={busy} onClick={onDone}>{busy ? 'Đang lưu…' : 'Hoàn tất, vào app'}</button>
    </div>
  );
}

function Perm({ icon, tint, title, status, uses, never, children }: {
  icon: ReactNode; tint: string; title: string; status: ReactNode; uses: string; never: string; children?: ReactNode;
}) {
  return (
    <section className="card stack" style={{ padding: 16, boxShadow: 'var(--shadow-sm)', gap: 8 }}>
      <div className="row between wrap">
        <h3 className="row"><span className="icon-chip" style={{ background: `var(--${tint})` }}>{icon}</span>{title}</h3>
        {status}
      </div>
      <p className="small"><b>Dùng để:</b> {uses}</p>
      <p className="small muted"><b>Không bao giờ:</b> {never}</p>
      {children && <div>{children}</div>}
    </section>
  );
}
