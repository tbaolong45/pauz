import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, Download, KeyRound, Puzzle, ShieldCheck, ShieldOff } from 'lucide-react';
import { useApp } from '../lib/app';
import { rpc, supabase } from '../lib/supabase';
import { EXT_ZIP, useExtension } from '../lib/extension';
import { useToast } from '../components/ui';

const STEPS = [
  'Bấm "Tải extension" và giải nén file zip (được thư mục pauz-extension).',
  'Mở trang chrome://extensions trên Chrome, Edge, Cốc Cốc hoặc Brave (dán vào thanh địa chỉ).',
  'Bật "Chế độ dành cho nhà phát triển" (Developer mode) ở góc phải.',
  'Bấm "Tải tiện ích đã giải nén" (Load unpacked) rồi chọn thư mục pauz-extension.',
  'Ghim biểu tượng Pauz trên thanh công cụ, bấm vào và đăng nhập bằng tài khoản Pauz này.',
];

const DOES = [
  'Tính giờ lướt khi tab đang mở và cửa sổ đang chọn, trừ dần vào bình thời gian.',
  'Chỉ tính các khu vực gây nghiện: Newsfeed, Reels, Stories, Watch của Facebook; Home, Reels, Explore của Instagram; trang chủ và Shorts của YouTube; toàn bộ TikTok. Tin nhắn, Groups, tìm kiếm YouTube vẫn dùng tự do.',
  'Bình cạn: đếm ngược 10 giây rồi khóa trang, mời chơi Mini training hoặc học để nạp thêm.',
  'Hết hạn mức ngày: nhắc lại Việc hôm nay, so sánh với bạn cùng nhóm, có nút Bỏ cuộc (10 phút, tối đa 3 lần/ngày, lý do gửi vào nhóm).',
  'Đang Lock-in mà mở trang mạng xã hội: cảnh báo 5 giây, ở lại thì phiên học bị dừng.',
  'Tắt chặn hoặc gỡ extension: cần mã duyệt 6 số từ bạn cùng nhóm, hoặc chờ 24 giờ. Gỡ mà chưa được duyệt thì nhóm sẽ được báo.',
];

export default function Extension() {
  const { session } = useApp();
  const ext = useExtension();
  const [protection, setProtection] = useState<boolean | null>(null);
  const [toast, showToast] = useToast();

  useEffect(() => {
    // giống private.protection_on: "tắt chặn tạm thời" tự hết sau 24 giờ
    supabase.from('protection').select('enabled, kind, changed_at').eq('user_id', session.user.id).maybeSingle()
      .then(({ data }) => setProtection(!data || data.enabled || (data.kind === 'pause' && Date.now() - Date.parse(data.changed_at) > 86_400_000)));
  }, [session.user.id]);

  async function enable() {
    try { await rpc('enable_protection'); setProtection(true); showToast('Đã bật lại chế độ chặn.'); }
    catch (e) { showToast((e as Error).message); }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="row"><Puzzle size={30} color="var(--violet)" aria-hidden="true" /> Extension cho máy tính</h1>
          <p className="muted">Phần chặn và nhắc nhở của Pauz trên trình duyệt máy tính.</p>
        </div>
        <div className="row wrap">
          {ext
            ? <span className="chip" style={{ background: 'var(--mint)' }}><CheckCircle2 size={14} aria-hidden="true" /> Đã cài trên trình duyệt này (v{ext})</span>
            : <span className="chip">Chưa phát hiện extension trên trình duyệt này</span>}
          {protection !== null && (protection
            ? <span className="chip" style={{ background: 'var(--sky-soft)' }}><ShieldCheck size={14} aria-hidden="true" /> Chế độ chặn: đang bật</span>
            : <span className="chip" style={{ background: '#FFE4E8' }}><ShieldOff size={14} aria-hidden="true" /> Chế độ chặn: đang tắt</span>)}
        </div>
      </div>

      <div className="grid grid-2" style={{ flex: 1, gridAutoRows: 'auto' }}>
        <section className="card tint-violet stack" aria-labelledby="install-h">
          <div className="row between wrap">
            <h2 id="install-h">Cài đặt (khoảng 2 phút)</h2>
            <a className="btn primary" href={EXT_ZIP} download><Download size={18} aria-hidden="true" /> Tải extension</a>
          </div>
          <ol className="stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 12 }}>
            {STEPS.map((t, i) => (
              <li key={t} className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
                <span className="icon-chip num" style={{ background: '#fff', width: 32, height: 32, flexShrink: 0 }}>{i + 1}</span>
                <span style={{ paddingTop: 4 }}>{t}</span>
              </li>
            ))}
          </ol>
          <button className="btn sm" style={{ alignSelf: 'flex-start' }}
            onClick={() => { navigator.clipboard.writeText('chrome://extensions'); showToast('Đã chép chrome://extensions'); }}>
            <Copy size={16} aria-hidden="true" /> Chép địa chỉ chrome://extensions
          </button>
          <p className="small muted">Bản dùng thử cài thủ công vì chưa đưa lên Chrome Web Store. Chưa hỗ trợ Firefox và Safari.</p>
        </section>

        <div className="stack" style={{ gap: 20 }}>
          <section className="card stack" aria-labelledby="does-h">
            <h2 id="does-h">Extension làm gì?</h2>
            <ul className="stack" style={{ margin: 0, paddingLeft: 20, gap: 8 }}>
              {DOES.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </section>
          <section className="card tint-sky stack" aria-labelledby="perm-h">
            <h2 id="perm-h">Quyền extension xin</h2>
            <p className="small"><b>Trang được đọc địa chỉ:</b> tiktok.com, facebook.com, instagram.com, youtube.com và trang Pauz. Không đọc nội dung, tin nhắn hay mật khẩu.</p>
            <p className="small"><b>Quyền khác:</b> lưu trạng thái đăng nhập (storage), hẹn giờ đồng bộ (alarms), thông báo khi bình sắp cạn (notifications).</p>
          </section>
          {protection === false && (
            <section className="card stack" style={{ background: '#FFE4E8' }}>
              <h2 className="row"><KeyRound size={22} aria-hidden="true" /> Chế độ chặn đang tắt</h2>
              <p className="small">Bạn đã được nhóm duyệt tắt chặn. Bật lại bất cứ lúc nào, không cần mã.</p>
              <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={enable}>Bật lại chế độ chặn</button>
            </section>
          )}
        </div>
      </div>
      {toast}
    </>
  );
}
