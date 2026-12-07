// Chạy trên trang Pauz: báo cho web app biết extension đã cài (trang Extension và bước Quyền hiện "Đã kết nối"),
// và chuyển tin đồng bộ tài khoản giữa web (web/src/lib/extension.ts) và background.js.
document.documentElement.dataset.pauzExt = chrome.runtime.getManifest().version;

const send = (msg) => new Promise((ok) => chrome.runtime.sendMessage(msg, (r) => ok(r ?? { error: chrome.runtime.lastError?.message })));
const reply = (data) => window.postMessage({ pauz: 'ext-reply', ...data }, location.origin);

window.addEventListener('message', async (e) => {
  if (e.source !== window || e.origin !== location.origin) return;
  if (e.data?.pauz === 'ext-ask') reply(await send({ type: 'whoami' }));
  if (e.data?.pauz === 'ext-adopt') {
    const r = await send({ type: 'adopt', token_hash: e.data.token_hash });
    // kèm uid hiện tại kể cả khi lỗi: tab khác có thể vừa đồng bộ xong đúng tài khoản này
    reply({ ...(r.error ? { error: r.error } : {}), ...(await send({ type: 'whoami' })) });
  }
});
