// Service worker của extension Pauz. Server (Supabase RPC) quyết định bình, bỏ cuộc, phiên học, mã duyệt;
// ở đây chỉ gom giây lướt, đồng bộ trạng thái và báo cho content script nên hiện gì.
importScripts('config.js', 'sites.js');
const { SUPABASE_URL, ANON_KEY, APP_URL } = self.PAUZ_CONFIG;

// pending: giây chưa gửi; inflight: giây đang gửi (vẫn trừ vào bình cho tới khi server trả state mới)
const mem = { loaded: false, auth: null, state: null, stateAt: 0, pending: 0, inflight: 0, offset: 0 };

async function load() {
  if (mem.loaded) return;
  Object.assign(mem, await chrome.storage.local.get(['auth', 'state', 'stateAt', 'pending']), { loaded: true });
  mem.pending ||= 0;
}
const save = () => chrome.storage.local.set({ auth: mem.auth, state: mem.state, stateAt: mem.stateAt, pending: mem.pending });

// ===== Supabase REST =====
async function authCall(path, body) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST', headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error_description || j.msg || j.message || `HTTP ${r.status}`), { status: r.status });
  return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + j.expires_in * 1000, email: j.user?.email };
}

// user id lấy từ access token (JWT) để so với tài khoản đang đăng nhập web
const uid = () => { try { return JSON.parse(atob(mem.auth.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch { return null; } };

async function start(auth) {
  Object.assign(mem, { auth, state: null, stateAt: 0, pending: 0 });
  try {
    await rpc('enable_protection');  // đăng nhập lại = bật lại chặn
    await refreshState();
  } finally { await save(); }
  return handlers.status();
}

let refreshing = null;
async function token() {
  if (!mem.auth) return null;
  if (Date.now() < mem.auth.expires_at - 60_000) return mem.auth.access_token;
  refreshing ||= authCall('token?grant_type=refresh_token', { refresh_token: mem.auth.refresh_token })
    .then((a) => { mem.auth = { ...a, email: a.email || mem.auth.email }; })
    // Chỉ khi refresh token hỏng/bị thu hồi (400/401) mới đăng xuất. 429, 5xx, mất mạng: giữ phiên (và giữ chặn), thử lại sau.
    .catch((e) => { if (e.status === 400 || e.status === 401) mem.auth = null; })
    .finally(() => { refreshing = null; save(); });
  await refreshing;
  return mem.auth?.access_token ?? null;
}

async function rpc(fn, args = {}) {
  const t = await token();
  if (!t) throw new Error('not_logged_in');
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: ANON_KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.message || `HTTP ${r.status}`);
  return j;
}

function setState(s) {
  mem.state = s;
  mem.stateAt = Date.now();
  mem.offset = Date.parse(s.server_now) - Date.now();
}

async function refreshState() {
  setState(await rpc('ext_state'));
  await save();
}

let flushing = null;
async function flush() {
  if (!mem.pending || flushing) return flushing;
  const n = Math.min(120, mem.pending);
  mem.pending -= n;
  mem.inflight = n;
  flushing = rpc('tick_scroll', { p_seconds: n })
    .then(setState)
    .catch(() => { mem.pending += n; })  // lỗi mạng: giữ lại, gửi lần sau
    .finally(() => { mem.inflight = 0; flushing = null; save(); });
  return flushing;
}

// ===== Chế độ hiển thị cho một tab =====
function view(url) {
  if (!mem.auth) return { mode: 'loggedout' };
  const site = blacklistSite(url);
  const s = mem.state;
  if (!site || !s) return { mode: 'free' };
  if (!s.protection) return { mode: 'off' };
  const now = Date.now() + mem.offset;
  // phiên đã đủ giờ (vd. đóng tab web nên chưa ai bấm kết thúc) thì không cảnh báo nữa
  const os = s.open_session;
  if (os && Date.parse(os.started_at) + os.planned_min * 60_000 > now) return { mode: 'study', site, session: os.id };
  const giveupLeft = s.giveup_until ? Math.floor((Date.parse(s.giveup_until) - now) / 1000) : 0;
  if (giveupLeft > 0) return { mode: 'giveup', site, left: giveupLeft };
  const tank = Math.max(0, s.tank_seconds - mem.pending - mem.inflight);
  if (tank > 0) return { mode: 'count', site, tank };
  return {
    mode: s.minutes_converted >= s.limit_minutes ? 'limit' : 'empty', site,
    limit: s.limit_minutes, scrollMin: Math.floor(s.scroll_seconds / 60), giveups: s.giveups,
    tasks: s.tasks, friends: s.friends, group: s.group, lastReasons: s.last_reasons, wallet: s.wallet,
  };
}

// ===== Tin nhắn từ content script và popup =====
const handlers = {
  // content gửi mỗi giây; watching = tab hiện + cửa sổ đang chọn + chưa bị khóa
  async tick({ url, watching }) {
    const v0 = view(url);
    if (watching && ['count', 'giveup', 'empty', 'limit'].includes(v0.mode)) {
      mem.pending += 1;
      const tank = mem.state.tank_seconds - mem.pending - mem.inflight;
      if (tank === 60 && v0.mode === 'count') notify('Còn 1 phút lướt', 'Bình thời gian sắp cạn. Chuẩn bị dừng nhé!');
      if (mem.pending >= 10 || (tank <= 0 && v0.mode === 'count')) flush();
    }
    if (mem.auth && Date.now() - mem.stateAt > 20_000) refreshState().catch(() => {});
    return view(url);
  },
  // tab vừa được chọn lại / trang mới mở (fresh): lấy trạng thái mới (vd. vừa đổi điểm hoặc vừa bắt đầu Lock-in trên web app)
  async focus({ url, fresh }) {
    if (mem.auth && (fresh || Date.now() - mem.stateAt > 2_000)) {
      await flush();
      await refreshState().catch(() => {});
    }
    return view(url);
  },
  async giveUp({ reason, answers }) {
    await flush();
    setState(await rpc('give_up', { p_reason: reason, p_answers: answers }));
    await save();
    return { ok: true };
  },
  async studyViolation({ session, site }) {
    const r = await rpc('stop_study_violation', { p_session: session, p_site: site });
    await refreshState();
    notify('Phiên học đã dừng', `Bạn ở lại ${site} quá 5 giây khi đang Lock-in.`);
    return r;
  },
  async leave(_msg, sender) {
    await chrome.tabs.update(sender.tab.id, { url: `${APP_URL}study` });
    return { ok: true };
  },
  async openApp({ path }) {
    await chrome.tabs.create({ url: APP_URL + (path || '') });
    return { ok: true };
  },
  // ===== popup =====
  async status() {
    if (mem.auth) await refreshState().catch(() => {});
    return { email: mem.auth?.email ?? null, state: mem.state, appUrl: APP_URL };
  },
  login: async ({ email, password }) => start(await authCall('token?grant_type=password', { email, password })),
  // ===== đồng bộ với tài khoản đang đăng nhập trên web (app-bridge.js) =====
  whoami: () => ({ uid: uid() }),
  async adopt({ token_hash }) {
    if (mem.auth) {
      // Đổi tài khoản khi đang chặn = lách chặn (giống đăng xuất, quyết định 66)
      await refreshState().catch(() => {});
      if (mem.state?.protection) throw new Error('other_account_protected');
      await flush();
    }
    // token_hash dùng một lần do edge function ext-session cấp: phiên mới, riêng của extension
    return start(await authCall('verify', { type: 'magiclink', token_hash }));
  },
  async logout() {
    if (mem.state?.protection) throw new Error('Đang bật chặn: cần mã duyệt từ nhóm (hoặc chờ 24 giờ) trước khi đăng xuất.');
    await flush();
    Object.assign(mem, { auth: null, state: null, stateAt: 0, pending: 0 });
    await save();
    return { ok: true };
  },
  async requestUnlock({ kind, reason }) { await rpc('request_unlock', { p_kind: kind, p_reason: reason }); return handlers.status(); },
  async redeem({ code }) {
    const r = await rpc('redeem_unlock', { p_code: code });
    await refreshState();
    return r;
  },
  async cancelUnlock() { await rpc('cancel_unlock'); return handlers.status(); },
  async enableProtection() { await rpc('enable_protection'); return handlers.status(); },
};

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const h = handlers[msg?.type];
  if (!h) return false;
  load().then(() => h(msg, sender)).then(reply, (e) => reply({ error: e.message }));
  return true;  // trả lời bất đồng bộ
});

function notify(title, message) {
  chrome.notifications.create({ type: 'basic', iconUrl: 'icons/128.png', title: `Pauz: ${title}`, message });
}

// Chrome không cho chặn gỡ extension: khi bị gỡ, mở trang Pauz để báo nhóm (rào cản tâm lý, quyết định 29).
const setUninstall = () => chrome.runtime.setUninstallURL(`${APP_URL}uninstalled`);
chrome.runtime.onInstalled.addListener(({ reason }) => {
  setUninstall();
  // Vừa cài: mở Pauz. Người đang dở onboarding quay về bước quyền (tab mới đã có extension nên hiện "Đã kết nối").
  if (reason === 'install') chrome.tabs.create({ url: APP_URL });
});
chrome.runtime.onStartup.addListener(setUninstall);

// Gửi giây còn tồn và làm mới trạng thái mỗi phút kể cả khi không có tab nào gửi tick.
chrome.alarms.create('sync', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener(() => load().then(async () => {
  if (!mem.auth) return;
  await flush();
  await refreshState().catch(() => {});
}));
