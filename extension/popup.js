// Popup: đăng nhập, xem bình, xin tắt chặn / gỡ (mã duyệt 6 số từ nhóm hoặc chờ 24 giờ), bật lại chặn.
const app = document.getElementById('app');
const who = document.getElementById('who');
const pill = document.getElementById('pill');
const TANK_MAX = 2700;  // bình tối đa 45 phút (giống server)
const send = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, (r) => res(r ?? { error: 'Không kết nối được extension' })));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (sec) => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.max(0, sec) % 60).padStart(2, '0')}`;
const $ = (s) => app.querySelector(s);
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

// icon lucide (stroke) dùng lại nhiều chỗ
const I = (d, size = 16, color = 'currentColor') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  shieldOff: '<path d="m2 2 20 20"/><path d="M5 5a1 1 0 0 0-1 1v7c0 5 3.5 7.5 7.67 8.94a1 1 0 0 0 .67.01c2.35-.82 4.48-1.97 5.86-3.71"/><path d="M9.31 3.69a1.17 1.17 0 0 1 1.45-.41C12.51 4.8 15 6 17 6a1 1 0 0 1 1 1v6c0 .53-.04 1.04-.12 1.53"/>',
  hourglass: '<path d="M5 22h14M5 2h14M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/>',
  brain: '<path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/>',
  coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18M7 6h1v4M16.71 13.88l.7.71-2.82 2.82"/>',
  key: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4M21 2l-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
};

function setHeader(email, st) {
  who.textContent = email ?? 'Lướt có chủ đích';
  pill.className = st ? `pill ${st.protection ? 'on' : 'off'}` : '';
  pill.innerHTML = st ? `${I(st.protection ? ICON.shield : ICON.shieldOff, 14)}${st.protection ? 'Đang chặn' : 'Tắt chặn'}` : '';
}
const noteHtml = (note) => note
  ? `<p class="note ${note.startsWith('✓') ? 'ok' : 'err'}" role="alert">${I(note.startsWith('✓') ? ICON.check : ICON.alert)}<span>${esc(note.replace(/^✓ /, ''))}</span></p>` : '';

async function show(prefetched) {
  const s = prefetched?.state !== undefined ? prefetched : await send({ type: 'status' });
  if (s.error) { app.innerHTML = noteHtml(msg(s.error)); return; }
  setHeader(s.email, s.email ? s.state : null);
  if (!s.email) return loginView(s.appUrl);
  statusView(s);
}

function loginView(appUrl, err = '', email = '') {
  app.innerHTML = `<form class="card stack" id="f">
    <div><h1>Đăng nhập</h1><p class="muted small">Đăng nhập trên trang Pauz là extension <b>tự dùng chung tài khoản đó</b>. Đăng nhập xong, extension bắt đầu tính giờ lướt và bật chế độ chặn.</p></div>
    ${appUrl ? '<button type="button" class="primary" id="open-app">Mở Pauz để đăng nhập</button><p class="small muted center">hoặc đăng nhập bằng mật khẩu</p>' : ''}
    <label class="field">Email<input id="email" type="email" autocomplete="email" required value="${esc(email)}"></label>
    <label class="field">Mật khẩu<input id="pw" type="password" autocomplete="current-password" required></label>
    ${noteHtml(err)}
    <button type="submit">Đăng nhập</button>
    ${appUrl ? '<p class="small muted center">Chưa có tài khoản? <button type="button" class="ghost" id="signup">Đăng ký trên Pauz</button></p>' : ''}
  </form>`;
  (email ? $('#pw') : $('#email')).focus();
  $('#signup') && ($('#signup').onclick = () => chrome.tabs.create({ url: `${appUrl}login?mode=up` }));
  $('#open-app') && ($('#open-app').onclick = () => chrome.tabs.create({ url: `${appUrl}login` }));
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    e.submitter.disabled = true;
    e.submitter.textContent = 'Đang đăng nhập…';
    const r = await send({ type: 'login', email: $('#email').value.trim(), password: $('#pw').value });
    if (r.error) loginView(appUrl, msg(r.error), $('#email').value); else show(r);
  };
}

function tankCard(st) {
  const pct = Math.round(Math.min(1, Math.max(0, st.tank_seconds) / TANK_MAX) * 100);
  return `<section class="card" aria-labelledby="tank-h">
    <div class="row between">
      <span class="eyebrow" id="tank-h">Bình thời gian</span>
      <span class="ico" style="background:var(--sky)">${I(ICON.hourglass)}</span>
    </div>
    <div class="tank-num"><b>${fmt(st.tank_seconds)}</b><span class="muted">phút lướt còn lại</span></div>
    <div class="bar" role="meter" aria-label="Mức bình" aria-valuemin="0" aria-valuemax="45" aria-valuenow="${Math.floor(st.tank_seconds / 60)}"><i style="width: ${pct}%"></i></div>
    ${st.tank_seconds <= 0 && st.protection ? '<p class="hint">Bình đang cạn nên mạng xã hội sẽ bị khóa. Chơi Mini training hoặc Lock-in học để kiếm điểm, rồi đổi ra phút.</p>' : ''}
    <div class="stats">
      <div class="stat"><b>${Math.floor(st.scroll_seconds / 60)}</b><span>phút đã lướt</span></div>
      <div class="stat"><b>${st.minutes_converted}/${st.limit_minutes}</b><span>phút đã đổi</span></div>
      <div class="stat"><b>${st.wallet}</b><span>điểm trong ví</span></div>
    </div>
  </section>`;
}

function unlockBlock(st) {
  const u = st.unlock;
  if (!st.protection) {
    return `<section class="card red stack">
      <div><h2>Chế độ chặn đang tắt</h2><p class="small muted">Bạn đã được duyệt. Giờ có thể gỡ extension hoặc đăng xuất. Bật lại bất cứ lúc nào, không cần mã.</p></div>
      <button class="primary" id="enable">${I(ICON.shield)} Bật lại chặn</button>
      <button id="logout">Đăng xuất</button>
    </section>`;
  }
  if (u) {
    const auto = new Date(u.auto_at);
    const canAuto = Date.now() >= auto.getTime();
    const pad = (n) => String(n).padStart(2, '0');
    const when = `${pad(auto.getHours())}:${pad(auto.getMinutes())} ngày ${pad(auto.getDate())}/${pad(auto.getMonth() + 1)}`;
    return `<form class="card violet stack" id="redeem">
      <div class="row"><span class="ico" style="background:#fff">${I(ICON.key)}</span>
        <div><h2>Đang xin ${u.kind === 'uninstall' ? 'gỡ extension' : 'tắt chặn 24 giờ'}</h2>
        <p class="small muted">${u.code_issued ? 'Đã có bạn cấp mã. Nhập mã 6 số bạn ấy gửi.' : 'Yêu cầu đã gửi vào nhóm. Chờ một bạn bấm "Cấp mã 6 số".'}</p></div></div>
      <label class="field">Mã duyệt<input id="code" class="otp" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="••••••"></label>
      <button class="primary" type="submit">Xác nhận mã</button>
      ${canAuto ? '<button type="button" id="wait">Mở không cần mã (đã đủ 24 giờ)</button>'
        : `<p class="small muted center">Không ai duyệt thì tự mở được lúc <b style="white-space:nowrap">${when}</b>.</p>`}
      <p class="center"><button type="button" class="ghost" id="cancel">Hủy yêu cầu</button></p>
    </form>`;
  }
  return `<details class="more">
    <summary>${I(ICON.key)} Xin tắt chặn hoặc gỡ extension <span class="chev">${I(ICON.chev)}</span></summary>
    <form class="stack" id="req">
      <p class="small muted">Cần mã duyệt 6 số từ một bạn trong nhóm. Không ai duyệt thì tự mở sau 24 giờ${st.group ? '' : ' (bạn chưa có nhóm nên chỉ có cách chờ 24 giờ)'}.</p>
      <fieldset><legend>Bạn muốn</legend>
        <div class="seg">
          <label><input type="radio" name="kind" value="pause" checked>Tắt chặn 24 giờ</label>
          <label><input type="radio" name="kind" value="uninstall">Gỡ extension</label>
        </div>
      </fieldset>
      <label class="field">Lý do <span class="muted small" style="font-weight:400">(nhóm sẽ thấy)</span>
        <textarea id="reason" maxlength="200" placeholder="VD: Mình cần dùng Facebook cả ngày để chạy sự kiện CLB"></textarea></label>
      <button type="submit">Gửi yêu cầu vào nhóm</button>
    </form>
  </details>`;
}

function statusView({ email, state: st, appUrl }, note = '') {
  if (!st) { app.innerHTML = '<p class="muted center">Đang đồng bộ…</p>'; return; }
  setHeader(email, st);
  // đang chờ mã / đã tắt chặn: thẻ đó lên đầu; bình thường thì phần xin tắt chặn thu gọn ở cuối
  const block = unlockBlock(st);
  const active = !st.protection || !!st.unlock;
  const studying = st.protection && st.open_session && Date.parse(st.open_session.started_at) + st.open_session.planned_min * 60_000 > Date.now();
  app.innerHTML = `<div class="stack">
    ${noteHtml(note)}
    ${active ? block : ''}
    ${tankCard(st)}
    ${studying ? `<p class="card mint row small">${I(ICON.lock, 18)}<span><b>Đang Lock-in.</b> Mở mạng xã hội sẽ bị cảnh báo, ở lại 5 giây thì phiên dừng.</span></p>` : ''}
    <div class="actions">
      <button class="primary" id="train">${I(ICON.brain)} Mini training</button>
      <button id="convert">${I(ICON.coins)} Đổi điểm</button>
    </div>
    ${active ? '' : block}
  </div>`;

  const ctx = { email, appUrl };
  const redraw = (n, s = st) => statusView({ ...ctx, state: s }, n);
  $('#train').onclick = () => chrome.tabs.create({ url: `${appUrl}training` });
  $('#convert').onclick = () => chrome.tabs.create({ url: appUrl });
  const act = async (m, okNote) => {
    const r = await send(m);
    if (r.ok === false) return redraw(`${msg(r.error)} Còn ${r.attempts_left} lần thử.`);
    if (r.error) return redraw(msg(r.error));
    const s = r.state !== undefined ? r : await send({ type: 'status' });
    statusView(s, okNote);
  };
  $('#req') && ($('#req').onsubmit = (e) => {
    e.preventDefault();
    act({ type: 'requestUnlock', kind: $('#req').kind.value, reason: $('#reason').value.trim() }, '✓ Đã gửi yêu cầu vào nhóm.');
  });
  $('#redeem') && ($('#redeem').onsubmit = (e) => {
    e.preventDefault();
    const code = $('#code').value.replace(/\D/g, '');
    if (code.length !== 6) return redraw('Mã gồm đúng 6 chữ số.');
    act({ type: 'redeem', code }, st.unlock.kind === 'uninstall' ? '✓ Đã duyệt. Giờ bạn có thể gỡ extension.' : '✓ Đã tắt chặn trong 24 giờ.');
  });
  $('#wait') && ($('#wait').onclick = () => act({ type: 'redeem', code: '' }, '✓ Đã tắt chặn (đủ 24 giờ).'));
  $('#cancel') && ($('#cancel').onclick = () => act({ type: 'cancelUnlock' }, '✓ Đã hủy yêu cầu.'));
  $('#enable') && ($('#enable').onclick = () => act({ type: 'enableProtection' }, '✓ Đã bật lại chặn.'));
  $('#logout') && ($('#logout').onclick = async () => {
    const r = await send({ type: 'logout' });
    if (r.error) redraw(r.error); else { setHeader(null, null); loginView(appUrl); }
  });
}

show();
