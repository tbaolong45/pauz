import { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useApp } from '../lib/app';
import { errorText } from '../lib/supabase';
import { AVATAR_COLORS, AVATAR_ICONS, removePhoto, uploadPhoto } from '../lib/avatar';
import { Avatar } from './ui';

/** Chọn avatar: ảnh tải lên (lưu ngay) + hình có sẵn và màu nền (lưu cùng nút Lưu / Tiếp tục của trang cha). */
export default function AvatarPicker({ name, color, icon, onColor, onIcon }: {
  name: string; color: string; icon: string | null; onColor: (c: string) => void; onIcon: (i: string | null) => void;
}) {
  const { profile, saveProfile } = useApp();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const initial = (name || profile.display_name).trim().charAt(0).toUpperCase() || '?';

  async function run(job: () => Promise<void>, photoAt: string | null) {
    setErr(''); setBusy(true);
    try { await job(); await saveProfile({ avatar_photo_at: photoAt }); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  }
  function pick(f?: File) {
    if (!f) return;
    if (!f.type.startsWith('image/')) return setErr('Hãy chọn một file ảnh.');
    run(() => uploadPhoto(profile.id, f), new Date().toISOString());
  }
  const swatch = (on: boolean) => ({ width: 44, height: 44, borderRadius: '50%', cursor: 'pointer', border: on ? '4px solid var(--ink)' : 'var(--line)' });

  return (
    <fieldset className="field stack" style={{ border: 0, padding: 0, margin: 0, gap: 12 }}>
      <legend style={{ marginBottom: 6 }}>Avatar</legend>
      <div className="row wrap" style={{ gap: 14 }}>
        <Avatar id={profile.id} p={{ display_name: initial, avatar_color: color, avatar_icon: icon, avatar_photo_at: profile.avatar_photo_at }} size={72} />
        <div className="stack" style={{ gap: 6, flex: 1, minWidth: 200 }}>
          <div className="row wrap">
            <button type="button" className="btn sm" disabled={busy} onClick={() => file.current?.click()}>
              <ImagePlus size={16} aria-hidden="true" /> {busy ? 'Đang lưu…' : profile.avatar_photo_at ? 'Đổi ảnh' : 'Tải ảnh lên'}
            </button>
            {profile.avatar_photo_at && (
              <button type="button" className="btn sm ghost" disabled={busy} onClick={() => run(() => removePhoto(profile.id), null)}>
                <Trash2 size={16} aria-hidden="true" /> Xóa ảnh
              </button>
            )}
          </div>
          <p className="small muted">Ảnh <b>chỉ bạn cùng nhóm</b> thấy. <i>Người cùng phòng học hoặc buddy ẩn danh sẽ thấy hình và màu bạn chọn bên dưới.</i></p>
          <input ref={file} type="file" accept="image/*" hidden aria-label="Chọn ảnh avatar"
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </div>
      {err && <p className="error" role="alert">{err}</p>}

      <div className="row wrap" role="group" aria-label="Hình avatar" style={{ gap: 8 }}>
        <button type="button" onClick={() => onIcon(null)} aria-pressed={!icon} aria-label="Chữ cái đầu của tên"
          className="avatar" style={{ ...swatch(!icon), background: color, fontSize: 18 }}>{initial}</button>
        {Object.entries(AVATAR_ICONS).map(([k, [Icon, label]]) => (
          <button type="button" key={k} onClick={() => onIcon(k)} aria-pressed={icon === k} aria-label={`Hình ${label}`}
            className="avatar" style={{ ...swatch(icon === k), background: color }}><Icon size={22} strokeWidth={2.4} aria-hidden="true" /></button>
        ))}
      </div>

      <div className="row wrap" role="group" aria-label="Màu nền avatar">
        {AVATAR_COLORS.map((c) => (
          <button type="button" key={c} onClick={() => onColor(c)} aria-label={`Màu ${c}`} aria-pressed={color === c} style={{ ...swatch(color === c), background: c }} />
        ))}
      </div>
    </fieldset>
  );
}
