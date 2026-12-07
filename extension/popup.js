// Popup: đăng nhập, xem bình, xin tắt chặn / gỡ (mã duyệt 6 số từ nhóm hoặc chờ 24 giờ), bật lại chặn.
const app = document.getElementById('app');
const who = document.getElementById('who');
const send = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, (r) => res(r ?? { error: 'Không kết nối được extension' })));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (sec) => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.max(0, sec) % 60).padStart(2, '0')}`;
const ERR = {
  'Invalid login credentials': 'Sai email hoặc mật khẩu.',
  wrong_code: 'Mã không đúng.',
  code_expired: 'Mã đã hết hạn. Nhờ bạn trong nhóm cấp mã mới.',
  no_code_yet: 'Chưa có bạn nào cấp mã. Nhắn nhóm nhé!',
  too_many_attempts: 'Nhập sai quá 5 lần. Hủy yêu cầu và gửi lại.',
  wait_24h: 'Chưa đủ 24 giờ kể từ lúc gửi yêu cầu.',
  already_unlocked: 'Chế độ chặn đang tắt rồi.',
  no_request: 'Không có yêu cầu nào đang mở.',
  too_many_requests: 'Bạn đã gửi 3 yêu cầu trong 1 giờ qua. Thử lại sau nhé.',
  not_logged_in: 'Phiên đăng nhập đã hết. Đăng nhập lại nhé.',
};
const msg = (e) => ERR[e] || e;
const $ = (s) => app.querySelector(s);

async function show(prefetched) {
  const s = prefetched?.state !== undefined ? prefetched : await send({ type: 'status' });
  if (s.error) { app.innerHTML = `<p class="err">${esc(msg(s.error))}</p>`; return; }
  who.textContent = s.email ?? '';
  if (!s.email) return loginView();
  statusView(s);
}

function loginView(err = '', email = '') {
  app.innerHTML = `<form class="card" id="f">
    <h2>Đăng nhập Pauz</h2>
    <p class="muted small">Dùng tài khoản của web app. Đăng nhập sẽ bật chế độ chặn.</p>
    <label for="email">Email</label><input id="email" type="email" autocomplete="email" required value="${esc(email)}">
    <label for="pw">Mật khẩu</label><input id="pw" type="password" autocomplete="current-password" required>
    ${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}
    <button class="primary" type="submit">Đăng nhập</button>
  </form>`;
  (email ? $('#pw') : $('#email')).focus();
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    e.submitter.disabled = true;
    const r = await send({ type: 'login', email: $('#email').value.trim(), password: $('#pw').value });
    if (r.error) loginView(msg(r.error), $('#email').value); else show(r);
  };
}

function statusView({ state: st, appUrl }, note = '') {
  if (!st) { app.innerHTML = '<p class="muted">Đang đồng bộ…</p>'; return; }
  const u = st.unlock;
  const sessionNote = st.open_session ? '<p class="small"><b>Đang Lock-in:</b> mở trang mạng xã hội sẽ bị cảnh báo, sau 5 giây phiên dừng.</p>' : '';
  let block;
  if (!st.protection) {
    block = `<div class="card"><h2>Chế độ chặn đang tắt</h2>
      <p class="small muted">Bạn đã được duyệt. Giờ có thể gỡ extension hoặc đăng xuất.</p>
      <button class="primary" id="enable">Bật lại chặn</button><button id="logout">Đăng xuất</button></div>`;
  } else if (u) {
    const auto = new Date(u.auto_at);
    const canAuto = Date.now() >= auto.getTime();
    block = `<form class="card" id="redeem"><h2>Đang xin ${u.kind === 'uninstall' ? 'gỡ extension' : 'tắt chặn'}</h2>
      <p class="small">${u.code_issued ? 'Đã có bạn cấp mã. Nhập mã 6 số bạn ấy gửi:' : 'Yêu cầu đã gửi vào nhóm. Chờ một bạn bấm "Cấp mã 6 số" rồi nhập mã ở đây:'}</p>
      <label for="code" class="small">Mã duyệt</label>
      <input id="code" class="otp" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="••••••">
      <button class="primary" type="submit">Xác nhận mã</button>
      <button type="button" id="wait" ${canAuto ? '' : 'disabled'}>${canAuto ? 'Mở không cần mã (đã đủ 24 giờ)' : `Không ai duyệt? Tự mở lúc ${auto.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}`}</button>
      <button type="button" class="ghost" id="cancel">Hủy yêu cầu</button></form>`;
  } else {
    block = `<form class="card" id="req"><h2>Muốn tắt chặn hoặc gỡ?</h2>
      <p class="small muted">Cần mã duyệt 6 số từ một bạn trong nhóm, hoặc chờ 24 giờ.</p>
      <label for="kind" class="small">Bạn muốn</label>
      <select id="kind"><option value="pause">Tắt chặn tạm thời</option><option value="uninstall">Gỡ extension</option></select>
      <label for="reason" class="small">Lý do (nhóm sẽ thấy)</label>
      <textarea id="reason" maxlength="200" placeholder="VD: Mình cần dùng Facebook cả ngày để chạy sự kiện CLB"></textarea>
      <button type="submit">Gửi yêu cầu vào nhóm</button>
      ${st.group ? '' : '<p class="small muted">Bạn chưa có nhóm: chỉ mở được sau 24 giờ.</p>'}</form>`;
  }
  app.innerHTML = `<div class="card">
      <div class="stats">
        <div class="stat"><span class="small muted">Bình còn</span><b>${fmt(st.tank_seconds)}</b></div>
        <div class="stat"><span class="small muted">Đã lướt hôm nay</span><b>${Math.floor(st.scroll_seconds / 60)} phút</b></div>
      </div>
      <p class="small" style="margin-top:8px">Đã đổi ${st.minutes_converted}/${st.limit_minutes} phút · Ví ${st.wallet} điểm ·
        <span class="pill ${st.protection ? 'on' : 'off'}">${st.protection ? 'Đang chặn' : 'Tắt chặn'}</span></p>
      ${sessionNote}
      <button class="primary" id="open">Mở Pauz (đổi điểm, chơi, học)</button>
    </div>
    ${note ? `<p class="${note.startsWith('✓') ? 'ok' : 'err'}" role="alert">${esc(note)}</p>` : ''}
    ${block}`;

  const ctx = { appUrl };
  $('#open').onclick = () => chrome.tabs.create({ url: appUrl });
  const act = async (m, okNote) => {
    const r = await send(m);
    if (r.ok === false) return statusView({ state: st, appUrl }, `${msg(r.error)} Còn ${r.attempts_left} lần thử.`);
    if (r.error) return statusView({ state: st, appUrl }, msg(r.error));
    const s = r.state !== undefined ? r : await send({ type: 'status' });
    statusView(s, okNote);
  };
  $('#req') && ($('#req').onsubmit = (e) => { e.preventDefault(); act({ type: 'requestUnlock', kind: $('#kind').value, reason: $('#reason').value.trim() }, '✓ Đã gửi yêu cầu vào nhóm.'); });
  $('#redeem') && ($('#redeem').onsubmit = (e) => {
    e.preventDefault();
    const code = $('#code').value.replace(/\D/g, '');
    if (code.length !== 6) return statusView({ state: st, ...ctx }, 'Mã gồm đúng 6 chữ số.');
    act({ type: 'redeem', code }, u.kind === 'uninstall' ? '✓ Đã duyệt. Giờ bạn có thể gỡ extension.' : '✓ Đã tắt chặn.');
  });
  $('#wait') && ($('#wait').onclick = () => act({ type: 'redeem', code: '' }, '✓ Đã tắt chặn (đủ 24 giờ).'));
  $('#cancel') && ($('#cancel').onclick = () => act({ type: 'cancelUnlock' }, '✓ Đã hủy yêu cầu.'));
  $('#enable') && ($('#enable').onclick = () => act({ type: 'enableProtection' }, '✓ Đã bật lại chặn.'));
  $('#logout') && ($('#logout').onclick = async () => {
    const r = await send({ type: 'logout' });
    if (r.error) statusView({ state: st, ...ctx }, r.error); else { who.textContent = ''; loginView(); }
  });
}

show();
