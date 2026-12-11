import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, Copy, Download, KeyRound, Puzzle, ShieldCheck, ShieldOff } from 'lucide-react';
import { useApp } from '../lib/app';
import { rpc, supabase } from '../lib/supabase';
import { EXT_STORE, EXT_ZIP, useExtension } from '../lib/extension';
import { useToast } from '../components/ui';

const Code = ({ children }: { children: ReactNode }) => <code className="code">{children}</code>;

// In đậm: nút/mục cần bấm. Code: địa chỉ, tên thư mục. Nghiêng: nhãn tiếng Anh, ghi chú.
const STORE_STEPS: ReactNode[] = [
  <>Bấm <b>Cài từ Chrome Web Store</b>.</>,
  <>Bấm <b>Thêm vào Chrome</b> <i>(Add to Chrome)</i> rồi <b>Thêm tiện ích</b> <i>(Add extension)</i>.</>,
  <>Pauz tự mở lại trang web và <b>đăng nhập extension bằng tài khoản này</b>. <b>Ghim</b> biểu tượng Pauz lên thanh công cụ để xem nhanh bình thời gian.</>,
];

const MANUAL_STEPS: ReactNode[] = [
  <>Bấm <b>Tải file zip</b> rồi giải nén. Bạn sẽ có thư mục <Code>pauz-extension</Code>.</>,
  <>Mở <Code>chrome://extensions</Code> <i>(dán vào thanh địa chỉ)</i>.</>,
  <>Bật <b>Chế độ dành cho nhà phát triển</b> <i>(Developer mode)</i> ở góc trên bên phải.</>,
  <>Bấm <b>Tải tiện ích đã giải nén</b> <i>(Load unpacked)</i> và chọn thư mục <Code>pauz-extension</Code>.</>,
  <><b>Ghim</b> biểu tượng Pauz lên thanh công cụ, bấm vào và <b>đăng nhập bằng tài khoản Pauz này</b>.</>,
];

const Steps = ({ items }: { items: ReactNode[] }) => (
  <ol className="stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 12 }}>
    {items.map((t, i) => (
      <li key={i} className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <span className="icon-chip num" style={{ background: '#fff', width: 32, height: 32, flexShrink: 0 }}>{i + 1}</span>
        <span style={{ paddingTop: 4 }}>{t}</span>
      </li>
    ))}
  </ol>
);

const DOES: [string, ReactNode][] = [
  ['Tính giờ lướt', <>khi tab đang mở <i>và</i> cửa sổ đang được chọn, trừ dần vào bình thời gian.</>],
  ['Chỉ tính khu vực gây nghiện', <>Newsfeed, Reels, Stories, Watch của Facebook; Home, Reels, Explore của Instagram; trang chủ và Shorts của YouTube; toàn bộ TikTok. <i>Tin nhắn, Groups, tìm kiếm YouTube vẫn dùng tự do.</i></>],
  ['Bình cạn', <>đếm ngược <b>10 giây</b> rồi khóa trang, mời chơi Mini training hoặc học để nạp thêm.</>],
  ['Hết hạn mức ngày', <>nhắc lại Việc hôm nay, so sánh với bạn cùng nhóm. Có nút Bỏ cuộc <i>(10 phút, tối đa 3 lần/ngày, lý do gửi vào nhóm)</i>.</>],
  ['Đang Lock-in', <>mà mở trang mạng xã hội thì có cảnh báo <b>5 giây</b>. Ở lại thì phiên học bị dừng.</>],
  ['Tắt chặn hoặc gỡ', <>cần <b>mã duyệt 6 số</b> từ bạn cùng nhóm, hoặc chờ 24 giờ. Gỡ khi chưa được duyệt thì nhóm sẽ được báo.</>],
];

export default function Extension() {
  const { session } = useApp();
  const ext = useExtension();
  const sync = useExtension('pauzExtSync');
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
            ? <span className="chip" style={{ background: 'var(--mint)' }}><CheckCircle2 size={14} aria-hidden="true" /> Đã cài trên trình duyệt này (v{ext}){sync === 'ok' && ' · đã đăng nhập tài khoản này'}</span>
            : <span className="chip">Chưa phát hiện extension trên trình duyệt này</span>}
          {protection !== null && (protection
            ? <span className="chip" style={{ background: 'var(--sky-soft)' }}><ShieldCheck size={14} aria-hidden="true" /> Chế độ chặn: đang bật</span>
            : <span className="chip" style={{ background: '#FFE4E8' }}><ShieldOff size={14} aria-hidden="true" /> Chế độ chặn: đang tắt</span>)}
        </div>
      </div>
      {sync === 'blocked' && (
        <p className="card small" role="alert" style={{ background: '#FFF4D6' }}>
          <b>Extension đang đăng nhập một tài khoản Pauz khác và đang bật chặn</b>, nên chưa chuyển sang tài khoản này được.
          Tắt chặn ở tài khoản kia (mã duyệt từ nhóm hoặc chờ 24 giờ), đăng xuất trong extension, rồi tải lại trang này.
        </p>
      )}

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <section className="card tint-violet stack" aria-labelledby="install-h">
          <h2 id="install-h">Cài đặt (chưa tới 1 phút)</h2>
          <Steps items={STORE_STEPS} />
          <a className="btn primary" style={{ alignSelf: 'flex-start' }} href={EXT_STORE}><Puzzle size={18} aria-hidden="true" /> Cài từ Chrome Web Store</a>
          <p className="small muted">Dùng được trên Chrome, Cốc Cốc và Brave. <i>Edge: bật <b>Cho phép tiện ích từ cửa hàng khác</b> khi được hỏi.</i> Chưa hỗ trợ Firefox và Safari.</p>
          <details>
            <summary className="small" style={{ cursor: 'pointer', fontWeight: 700, minHeight: 32 }}>Không vào được Store? Cài thủ công bằng file zip</summary>
            <div className="stack" style={{ marginTop: 12 }}>
              <Steps items={MANUAL_STEPS} />
              <div className="row wrap">
                <a className="btn sm" href={EXT_ZIP} download><Download size={16} aria-hidden="true" /> Tải file zip</a>
                <button className="btn sm" style={{ maxWidth: '100%', flexWrap: 'wrap', rowGap: 2, padding: '6px 16px' }}
                  onClick={() => { navigator.clipboard.writeText('chrome://extensions'); showToast('Đã chép chrome://extensions'); }}>
                  <Copy size={16} aria-hidden="true" /> Chép địa chỉ <Code>chrome://extensions</Code>
                </button>
              </div>
              <p className="small muted"><i>Bản cài thủ công không tự cập nhật: khi có bản mới, tải zip lại và bấm nút tải lại trong <Code>chrome://extensions</Code>.</i></p>
            </div>
          </details>
        </section>

        <div className="stack" style={{ gap: 20 }}>
          <section className="card stack" aria-labelledby="does-h">
            <h2 id="does-h">Extension làm gì?</h2>
            <ul className="stack" style={{ margin: 0, paddingLeft: 20, gap: 8 }}>
              {DOES.map(([head, body]) => <li key={head}><b>{head}:</b> {body}</li>)}
            </ul>
          </section>
          <section className="card tint-sky stack" aria-labelledby="perm-h">
            <h2 id="perm-h">Quyền extension xin</h2>
            <p className="small"><b>Trang được đọc địa chỉ:</b> tiktok.com, facebook.com, instagram.com, youtube.com và trang Pauz. <i>Không</i> đọc nội dung, tin nhắn hay mật khẩu.</p>
            <p className="small"><b>Quyền khác:</b> lưu trạng thái đăng nhập <i>(storage)</i>, hẹn giờ đồng bộ <i>(alarms)</i>, thông báo khi bình sắp cạn <i>(notifications)</i>.</p>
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
