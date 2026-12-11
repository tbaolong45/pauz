import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/** File zip extension được workflow Pages build cùng web (scripts/build-extension.mjs). */
export const EXT_ZIP = `${import.meta.env.BASE_URL}pauz-extension.zip`;

/** Trang Pauz trên Chrome Web Store: cách cài chính. Zip ở trên chỉ còn là đường dự phòng (cài thủ công). */
export const EXT_STORE = 'https://chromewebstore.google.com/detail/cpbfpllfonbienlgnjbcmekbgclejhkm';

type Key = 'pauzExt' | 'pauzExtSync';
const read = (k: Key) => document.documentElement.dataset[k] ?? null;

/**
 * pauzExt: phiên bản extension nếu nó đã gắn vào trang này (extension/app-bridge.js đặt data-pauz-ext trên <html>), ngược lại null.
 * pauzExtSync: kết quả syncExtension: 'ok' | 'blocked' (extension đang chặn ở tài khoản khác) | 'error'.
 */
export function useExtension(key: Key = 'pauzExt'): string | null {
  const [v, setV] = useState(() => read(key));
  useEffect(() => {
    const id = window.setInterval(() => setV(read(key)), 1000);
    return () => window.clearInterval(id);
  }, [key]);
  return v;
}

/**
 * Cho extension đăng nhập đúng tài khoản đang dùng trên web. Extension giữ phiên RIÊNG (quyết định 66):
 * edge function ext-session cấp token_hash dùng một lần, extension tự đổi lấy phiên. Trả về hàm dọn listener.
 */
export function syncExtension(uid: string): () => void {
  const set = (v: string) => { document.documentElement.dataset.pauzExtSync = v; };
  const ask = () => window.postMessage({ pauz: 'ext-ask' }, location.origin);  // không có extension thì không ai trả lời
  delete document.documentElement.dataset.pauzExtSync;
  let tries = 0, busy = false, timer = 0;
  const onMsg = async (e: MessageEvent) => {
    if (e.source !== window || e.data?.pauz !== 'ext-reply') return;
    if (e.data.uid === uid) { busy = false; return set('ok'); }
    if (e.data.error === 'other_account_protected') { busy = false; return set('blocked'); }
    if (e.data.error) {
      // Mỗi lần gọi ext-session vô hiệu token trước (vd. tab khác cũng đang đồng bộ): chờ ngẫu nhiên rồi hỏi lại,
      // có thể tab kia đã đồng bộ xong đúng tài khoản này.
      busy = false;
      if (tries < 3) timer = window.setTimeout(ask, 300 + Math.random() * 900); else set('error');
      return;
    }
    if (busy) return;  // trả lời của một câu hỏi trùng trong lúc đang đồng bộ
    if (tries >= 3) return set('error');
    busy = true; tries++;
    const { data, error } = await supabase.functions.invoke<{ token_hash: string }>('ext-session');
    if (error || !data?.token_hash) { busy = false; return set('error'); }
    window.postMessage({ pauz: 'ext-adopt', token_hash: data.token_hash }, location.origin);
  };
  window.addEventListener('message', onMsg);
  ask();
  return () => { window.removeEventListener('message', onMsg); window.clearTimeout(timer); };
}
