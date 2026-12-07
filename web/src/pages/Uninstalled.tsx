import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { rpc } from '../lib/supabase';

/** Chrome mở trang này khi extension bị gỡ (chrome.runtime.setUninstallURL). Chrome không cho chặn việc gỡ,
 *  nên Pauz báo cho nhóm: gỡ khi chưa được duyệt là rào cản tâm lý (DECISIONS.md quyết định 29). */
export default function Uninstalled() {
  const [res, setRes] = useState<{ approved: boolean; posted: boolean } | null>(null);
  const [err, setErr] = useState('');
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    rpc<{ approved: boolean; posted: boolean }>('report_uninstall').then(setRes, (e) => setErr((e as Error).message));
  }, []);

  return (
    <div className="card stack" style={{ maxWidth: 640, margin: '40px auto', padding: 32, gap: 16 }}>
      <h1>Extension Pauz đã được gỡ</h1>
      {!res && !err && <p className="muted">Đang cập nhật…</p>}
      {err && <p className="error" role="alert">{err}</p>}
      {res && (res.approved
        ? <p>Bạn đã được nhóm duyệt trước khi gỡ. {res.posted && 'Nhóm đã được báo.'}</p>
        : <p role="alert">Bạn gỡ extension khi <b>chưa có mã duyệt</b> từ nhóm. {res.posted ? 'Các bạn trong nhóm đã được thông báo.' : ''} Lần sau hãy xin mã duyệt 6 số trong extension trước khi gỡ.</p>)}
      <p className="muted">Đổi ý rồi? Cài lại chỉ mất 2 phút.</p>
      <div className="row wrap">
        <Link className="btn primary" to="/extension">Cài lại extension</Link>
        <Link className="btn" to="/">Về trang chủ</Link>
      </div>
    </div>
  );
}
