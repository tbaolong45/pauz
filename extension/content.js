// Giao diện Pauz trên TikTok / Facebook / Instagram / YouTube. Background quyết định chế độ (view.mode);
// ở đây chỉ vẽ: chip bình, đếm ngược 10 giây khi bình cạn, màn khóa, bỏ cuộc, cảnh báo 5 giây khi đang học.
(() => {
  if (window.top !== window || document.getElementById('pauz-root')) return;

  const GRACE_MS = 10_000;   // bình cạn giữa chừng: 10 giây rồi mới khóa (quyết định 20)
  const STUDY_MS = 5_000;    // đang học mà mở trang blacklist: 5 giây rồi dừng phiên (feedback A2)
  const Q1 = ['Giải trí cho đỡ chán', 'Xem tin nhắn / thông báo', 'Đang trốn việc', 'Thói quen, không có lý do'];
  const Q2 = ['Có', 'Không', 'Không chắc'];

  const host = document.createElement('div');
  host.id = 'pauz-root';
  host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;';
  const root = host.attachShadow({ mode: 'open' });
  // phím gõ trong overlay không lọt ra phím tắt của trang (vd. YouTube: k, f, space)
  ['keydown', 'keyup', 'keypress'].forEach((t) => host.addEventListener(t, (e) => e.stopPropagation()));
  document.documentElement.appendChild(host);

  root.innerHTML = `<style>
    :host { --ink:#1E1B3A; --muted:#5B5876; --violet:#6C47FF; --sky:#38BDF8; --mint:#2DD4A0; --red:#E11D48; --yellow:#FFD23F; --cream:#FFF8EC; }
    * { box-sizing: border-box; font-family: "Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--ink); }
    /* chip chỉ báo trạng thái: click xuyên qua xuống trang, rê chuột tới thì mờ đi để đọc được nội dung bên dưới */
    .chip { position: fixed; left: 12px; bottom: 12px; pointer-events: none; display: flex; align-items: center; gap: 8px; padding: 6px 12px;
      border: 2px solid var(--ink); border-radius: 999px; background: #fff; box-shadow: 0 3px 0 var(--ink); font-weight: 700; font-size: 13px; transition: opacity .15s; }
    .chip.peek { opacity: .1; }
    .chip b { font-variant-numeric: tabular-nums; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--sky); border: 2px solid var(--ink); }
    .banner { position: fixed; top: 16px; left: 50%; transform: translateX(-50%); pointer-events: auto; padding: 12px 20px; border: 3px solid var(--ink);
      border-radius: 16px; background: var(--yellow); box-shadow: 0 4px 0 var(--ink); font-weight: 700; font-size: 16px; }
    .wall { position: fixed; inset: 0; pointer-events: auto; display: grid; place-items: center; padding: 24px; overflow-y: auto;
      background: rgba(30, 27, 58, .72); backdrop-filter: blur(6px); }
    .card { width: min(560px, 100%); background: var(--cream); border: 3px solid var(--ink); border-radius: 24px; box-shadow: 6px 6px 0 var(--ink); padding: 28px; }
    .card.red { background: #FFE4E8; }
    h1 { font-size: 26px; line-height: 1.2; margin: 12px 0 8px; font-weight: 800; }
    h2 { font-size: 15px; margin: 18px 0 8px; font-weight: 800; }
    p { margin: 0 0 8px; font-size: 15px; line-height: 1.5; }
    .muted { color: var(--muted); }
    .icon { width: 56px; height: 56px; border: 3px solid var(--ink); border-radius: 16px; display: grid; place-items: center; }
    .btns { display: grid; gap: 10px; margin-top: 18px; }
    .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    button { cursor: pointer; min-height: 48px; padding: 0 18px; border: 2px solid var(--ink); border-radius: 999px; background: #fff;
      box-shadow: 0 3px 0 var(--ink); font-size: 15px; font-weight: 700; }
    button:disabled { opacity: .5; cursor: not-allowed; }
    button:focus-visible, textarea:focus-visible { outline: 3px solid var(--violet); outline-offset: 2px; }
    .primary { background: var(--violet); color: #fff; }
    .mint { background: var(--mint); }
    .link { border: 0; box-shadow: none; background: none; text-decoration: underline; color: var(--red); min-height: 40px; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 12px; background: #fff; border: 2px solid var(--ink); border-radius: 12px; font-size: 14px; }
    li.me { background: var(--yellow); }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .opt { min-height: 40px; font-size: 14px; box-shadow: none; }
    .opt[aria-pressed="true"] { background: var(--violet); color: #fff; }
    textarea { width: 100%; min-height: 80px; padding: 10px 12px; border: 2px solid var(--ink); border-radius: 14px; font-size: 15px; resize: vertical; background: #fff; }
    .count { font-size: 64px; font-weight: 800; text-align: center; font-variant-numeric: tabular-nums; margin: 8px 0; }
    .err { color: var(--red); font-weight: 700; }
  </style><div id="ui"></div>`;
  const ui = root.getElementById('ui');

  document.addEventListener('mousemove', (e) => {
    const c = ui.querySelector('.chip');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.classList.toggle('peek', e.clientX > r.left - 24 && e.clientX < r.right + 24 && e.clientY > r.top - 24 && e.clientY < r.bottom + 24);
  }, { passive: true });

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (sec) => `${String(Math.floor(Math.max(0, sec) / 60)).padStart(2, '0')}:${String(Math.max(0, sec) % 60).padStart(2, '0')}`;
  const ICON = {
    hourglass: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1E1B3A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 22h14M5 2h14M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/></svg>',
    clock: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1E1B3A" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    alert: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1E1B3A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/></svg>',
  };

  let dead = false;
  const send = (msg) => new Promise((res) => {
    try {
      chrome.runtime.sendMessage(msg, (r) => res(chrome.runtime.lastError ? null : r));
    } catch { dead = true; res(null); }  // extension vừa được tải lại / gỡ
  });

  // ===== trạng thái giao diện =====
  let lastMode = null;      // chế độ lần trước: biết bình vừa cạn giữa chừng hay vào trang khi đã cạn
  let graceUntil = null;
  let locked = false;
  let screen = 'main';      // 'main' | 'giveup' trong màn khóa
  let drawnKey = '';
  let study = null;         // { session, left, last, fired }
  let stopped = null;       // kết quả sau khi phiên học bị dừng, hiện tới khi người dùng đóng
  let lastView = null;
  const form = { q1: null, q2: null, reason: '', err: '', busy: false };

  function setLocked(on) {
    if (locked === on) return;
    locked = on;
    document.documentElement.style.overflow = on ? 'hidden' : '';
    if (!on) { screen = 'main'; Object.assign(form, { q1: null, q2: null, reason: '', err: '', busy: false }); }
  }
  // giữ video/nhạc dừng khi có màn che
  setInterval(() => { if (locked || study) document.querySelectorAll('video, audio').forEach((m) => { if (!m.paused) m.pause(); }); }, 400);

  function draw(key, html, bind) {
    if (key === drawnKey) return false;
    drawnKey = key;
    ui.innerHTML = html;
    bind?.();
    return true;
  }
  const $ = (sel) => ui.querySelector(sel);
  const on = (sel, fn) => { const el = $(sel); if (el) el.onclick = fn; };

  // ===== màn khóa: bình cạn / hết hạn mức =====
  function lockMain(v) {
    const limit = v.mode === 'limit';
    const left = 3 - v.giveups;
    const tasks = (v.tasks || []).map((t) => `<li><span>${t.done ? '✓' : '○'} ${esc(t.body)}</span></li>`).join('');
    const friends = (v.friends || []).map((f) => `<li class="${f.me ? 'me' : ''}"><span>${esc(f.name)}${f.me ? ' (bạn)' : ''}</span><span>${f.scroll_min} phút lướt · ${f.points} điểm</span></li>`).join('');
    const html = `<div class="wall" role="dialog" aria-modal="true" aria-labelledby="pz-h"><div class="card">
      <div class="icon" style="background:${limit ? 'var(--yellow)' : 'var(--sky)'}">${limit ? ICON.clock : ICON.hourglass}</div>
      <h1 id="pz-h">${limit ? 'Hết giờ lướt hôm nay' : 'Bình thời gian đã cạn'}</h1>
      ${limit
        ? `<p>Bạn đã dùng hết <b>${v.limit} phút</b> lướt của hôm nay. Quay lại với việc của mình nhé.</p>
           <h2>Việc hôm nay của bạn</h2>${tasks ? `<ul>${tasks}</ul>` : '<p class="muted">Bạn chưa ghi việc nào hôm nay. Ghi 1–3 việc chính trên Pauz nhé.</p>'}
           <h2>${v.group ? `So với nhóm “${esc(v.group)}” hôm nay` : 'So với bạn bè'}</h2>${friends && v.group ? `<ul>${friends}</ul>` : '<p class="muted">Vào một nhóm trên Pauz để so sánh và nhắc nhau bớt lướt.</p>'}`
        : `<p>Bạn đã dùng hết phút lướt đang có. Chơi Mini training hoặc Lock-in học để kiếm điểm, rồi đổi ra phút để lướt tiếp.</p>
           <p class="muted">Ví hiện có: <b>${v.wallet} điểm</b>${v.wallet >= 300 ? ', đủ để đổi thêm 5 phút' : ''}.</p>`}
      <div class="btns">
        ${limit
          ? '<button class="primary" id="pz-app">Mở Việc hôm nay trên Pauz</button>'
          : `<div class="row2"><button class="primary" id="pz-train">Chơi Mini training</button><button class="mint" id="pz-study">Lock-in học</button></div>
             <button id="pz-app">Đổi điểm trên Pauz</button>`}
        ${left > 0 ? `<button class="link" id="pz-giveup">Bỏ cuộc, lướt thêm 10 phút (còn ${left}/3 lượt hôm nay)</button>`
          : '<p class="muted" style="text-align:center">Hôm nay bạn đã dùng hết 3 lượt bỏ cuộc.</p>'}
      </div></div></div>`;
    draw(`lock|${v.mode}|${v.giveups}|${v.wallet}|${JSON.stringify(v.tasks)}|${JSON.stringify(v.friends)}`, html, () => {
      on('#pz-train', () => send({ type: 'openApp', path: 'training' }));
      on('#pz-study', () => send({ type: 'openApp', path: 'study' }));
      on('#pz-app', () => send({ type: 'openApp', path: '' }));
      on('#pz-giveup', () => { screen = 'giveup'; render(lastView); });
      $('button')?.focus();
    });
  }

  // ===== bỏ cuộc: 2 câu tự nhìn lại (không chấm) + lý do >= 15 ký tự =====
  function giveUpScreen(v) {
    const n = form.reason.trim().length;
    const ok = form.q1 && form.q2 && n >= 15 && !form.busy;
    const past = !v.group && v.lastReasons?.length
      ? `<h2>Những lần trước bạn đã viết</h2><ul>${v.lastReasons.map((r) => `<li><span>“${esc(r)}”</span></li>`).join('')}</ul>` : '';
    const html = `<div class="wall" role="dialog" aria-modal="true" aria-labelledby="pz-h"><div class="card red">
      <h1 id="pz-h">Trước khi bỏ cuộc…</h1>
      <p class="muted">Không có đúng sai. Chỉ cần thành thật với chính mình.</p>
      <h2>1. Lúc này bạn muốn lướt để làm gì?</h2>
      <div class="chips" role="group">${Q1.map((q, i) => `<button class="opt" data-q1="${i}" aria-pressed="${form.q1 === q}">${q}</button>`).join('')}</div>
      <h2>2. Lướt thêm 10 phút có ảnh hưởng tới việc nào hôm nay không?</h2>
      <div class="chips" role="group">${Q2.map((q, i) => `<button class="opt" data-q2="${i}" aria-pressed="${form.q2 === q}">${q}</button>`).join('')}</div>
      <h2><label for="pz-reason">3. Lý do bỏ cuộc (ít nhất 15 ký tự)</label></h2>
      <textarea id="pz-reason" maxlength="300" placeholder="VD: Mình cần xem tin nhắn nhóm bài tập lớn">${esc(form.reason)}</textarea>
      <p class="muted" id="pz-count">${n}/15 ký tự</p>
      <p>${v.group ? `Lý do sẽ được gửi vào nhóm <b>“${esc(v.group)}”</b>.` : 'Bạn chưa có nhóm: lý do được lưu vào nhật ký cá nhân để nhắc bạn lần sau.'}
         Bỏ cuộc không trừ điểm, không mất streak.</p>
      ${past}
      ${form.err ? `<p class="err" role="alert">${esc(form.err)}</p>` : ''}
      <div class="row2" style="margin-top:14px"><button id="pz-back">Quay lại</button>
        <button class="primary" id="pz-confirm" ${ok ? '' : 'disabled'}>${form.busy ? 'Đang gửi…' : 'Bỏ cuộc (+10 phút)'}</button></div>
    </div></div>`;
    draw(`giveup|${form.q1}|${form.q2}|${n >= 15}|${form.err}|${form.busy}`, html, () => {
      ui.querySelectorAll('[data-q1]').forEach((b) => { b.onclick = () => { form.q1 = Q1[+b.dataset.q1]; render(lastView); }; });
      ui.querySelectorAll('[data-q2]').forEach((b) => { b.onclick = () => { form.q2 = Q2[+b.dataset.q2]; render(lastView); }; });
      const ta = $('#pz-reason');
      ta.oninput = () => {
        form.reason = ta.value;
        $('#pz-count').textContent = `${ta.value.trim().length}/15 ký tự`;
        $('#pz-confirm').disabled = !(form.q1 && form.q2 && ta.value.trim().length >= 15);
      };
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
      on('#pz-back', () => { screen = 'main'; form.err = ''; render(lastView); });
      on('#pz-confirm', async () => {
        form.busy = true; form.err = ''; render(lastView);
        const r = await send({ type: 'giveUp', reason: form.reason.trim(), answers: [form.q1, form.q2] });
        form.busy = false;
        if (!r || r.error) {
          form.err = r?.error === 'giveup_limit' ? 'Hôm nay bạn đã dùng hết 3 lượt bỏ cuộc.' : `Không gửi được: ${r?.error ?? 'mất kết nối'}`;
          render(lastView);
          return;
        }
        setLocked(false);
        lastMode = 'giveup';
        tick(true);
      });
    });
  }

  // ===== đang học mà mở trang blacklist =====
  function studyWarning(v, visible) {
    const now = Date.now();
    if (!study || study.session !== v.session) study = { session: v.session, left: STUDY_MS, last: now, fired: false };
    if (visible) study.left -= now - study.last;  // chuyển sang tab khác thì tạm dừng đếm
    study.last = now;
    const sec = Math.max(0, Math.ceil(study.left / 1000));
    const html = `<div class="wall" role="alertdialog" aria-modal="true" aria-labelledby="pz-h" aria-describedby="pz-d"><div class="card red" style="text-align:center">
      <div class="icon" style="background:var(--yellow);margin:0 auto">${ICON.alert}</div>
      <h1 id="pz-h">Bạn đang trong phiên Lock-in!</h1>
      <p id="pz-d">${esc(v.site)} nằm trong danh sách chặn khi học. Rời trang ngay, nếu không phiên học sẽ dừng sau:</p>
      <div class="count" id="pz-sec" aria-live="assertive">${sec}</div>
      <p class="muted">Dừng phiên thì bạn vẫn có điểm cho số phút đã học, nhưng mất thưởng hoàn thành.</p>
      <div class="btns"><button class="primary" id="pz-leave">Rời trang, quay lại học</button></div>
    </div></div>`;
    if (!draw(`study|${v.session}`, html, () => { on('#pz-leave', () => send({ type: 'leave' })); $('#pz-leave').focus(); })) {
      $('#pz-sec').textContent = sec;
    }
    if (study.left <= 0 && !study.fired) {
      study.fired = true;
      send({ type: 'studyViolation', session: v.session, site: v.site }).then((r) => {
        stopped = r && !r.error ? r : { error: r?.error ?? 'mất kết nối' };
        study = null;
        render(lastView);
      });
    }
  }

  function studyStopped() {
    const r = stopped;
    const html = `<div class="wall" role="alertdialog" aria-modal="true" aria-labelledby="pz-h"><div class="card red" style="text-align:center">
      <div class="icon" style="background:var(--red);margin:0 auto">${ICON.alert}</div>
      <h1 id="pz-h">Phiên học đã dừng</h1>
      ${r.error ? `<p class="err">Không dừng được phiên: ${esc(r.error)}</p>`
        : `<p>${esc(r.stop_reason ?? '')}. Bạn nhận <b>${r.total} điểm</b> cho ${r.minutes} phút đã học, không có thưởng hoàn thành.</p>`}
      <div class="btns"><button class="primary" id="pz-app">Về Pauz, bắt đầu phiên mới</button><button id="pz-close">Đóng</button></div>
    </div></div>`;
    draw('stopped', html, () => {
      on('#pz-app', () => { stopped = null; send({ type: 'leave' }); });
      on('#pz-close', () => { stopped = null; setLocked(false); drawnKey = ''; render(lastView); });
      $('#pz-app').focus();
    });
  }

  // ===== vẽ theo chế độ =====
  function render(v, visible = true) {
    if (!v || v.error) return;
    lastView = v;
    if (stopped) { setLocked(true); studyStopped(); return; }
    if (v.mode !== 'study') study = null;

    switch (v.mode) {
      case 'count':
      case 'giveup':
        setLocked(false); graceUntil = null;
        draw(`chip|${v.mode}`, `<div class="chip" role="status"><span class="dot" style="background:${v.mode === 'giveup' ? 'var(--red)' : 'var(--sky)'}"></span>
          <span>${v.mode === 'giveup' ? 'Bỏ cuộc, còn' : 'Bình còn'} <b id="pz-t"></b></span></div>`);
        $('#pz-t').textContent = fmt(v.mode === 'giveup' ? v.left : v.tank);
        break;
      case 'empty':
      case 'limit':
        if (!locked) {
          // cạn giữa lúc đang xem: báo trước 10 giây; vào trang khi đã cạn: khóa ngay
          if (graceUntil === null) graceUntil = lastMode === 'count' || lastMode === 'giveup' ? Date.now() + GRACE_MS : 0;
          const left = Math.ceil((graceUntil - Date.now()) / 1000);
          if (left > 0) {
            draw(`grace|${v.mode}`, `<div class="banner" role="alert">${v.mode === 'limit' ? 'Hết hạn mức lướt hôm nay' : 'Bình thời gian đã cạn'}. Trang sẽ khóa sau <span id="pz-g"></span> giây</div>`);
            $('#pz-g').textContent = left;
            break;
          }
          setLocked(true);
        }
        if (screen === 'giveup') giveUpScreen(v); else lockMain(v);
        break;
      case 'study':
        setLocked(false);
        studyWarning(v, visible);
        break;
      case 'loggedout':
        setLocked(false);
        draw('loggedout', '<div class="chip" role="status"><span class="dot" style="background:#ccc"></span>Pauz chưa đăng nhập</div>');
        break;
      default:  // free, off
        setLocked(false); graceUntil = null;
        draw('', '');
    }
    lastMode = v.mode;
  }

  // ===== vòng lặp 1 giây =====
  let wasVisible = false;
  async function tick(force = false) {
    if (dead) return;
    const visible = document.visibilityState === 'visible' && document.hasFocus();
    let v;
    if ((visible && !wasVisible) || force === true) v = await send({ type: 'focus', url: location.href, fresh: force === true });
    v = (await send({ type: 'tick', url: location.href, watching: visible && !locked && !stopped })) ?? v;
    wasVisible = visible;
    render(v, visible);
  }
  setInterval(tick, 1000);
  tick(true);  // trang mới mở: luôn lấy trạng thái mới (vd. vừa bắt đầu Lock-in trên web app)
})();
