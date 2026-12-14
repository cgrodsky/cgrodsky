/* SunsetOS — an in-game computer OS for an open-world crime game.
   All names, brands, places and characters here are original. */
{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

/* ---------------- Save state ---------------- */
const SAVE = 'sunsetos.v1';
const fresh = () => ({
  cash: 48250, wanted: 0, min: 12 * 60, day: 1,
  wall: 'sunset', accent: '#ff3d7f',
  history: [{ t: 'Opening balance', a: 48250, d: 1 }],
  mail: [], jobsDone: [], activeJobs: [], portfolio: {},
  garage: [{ id: 'g0', name: 'Mako Coupe', color: '#ff3d7f', value: 18000 }],
  props: [], notes: 'Things to do:\n- Check mail from Dolores\n- Pick up a faster car\n- Keep the heat low',
});
let S;
try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(SAVE) || '{}')); } catch { S = fresh(); }
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch {} };

/* ---------------- Icons ---------------- */
const P = {
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  jobs: '<path d="M4 7h16v12H4z"/><path d="M9 7V5h6v2M4 12h16"/>',
  bank: '<path d="M3 10 12 4l9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18"/>',
  stocks: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  radio: '<rect x="3" y="8" width="18" height="12" rx="2"/><circle cx="8" cy="14" r="3"/><path d="M14 12h4M14 16h4M7 8l10-4"/>',
  term: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M12 15h5"/>',
  notes: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>',
  garage: '<path d="M5 16l2-6h10l2 6"/><rect x="3" y="16" width="18" height="4" rx="1"/><circle cx="7" cy="20" r="1"/><circle cx="17" cy="20" r="1"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  scanner: '<path d="M12 20a8 8 0 1 1 8-8"/><path d="M12 16a4 4 0 1 1 4-4"/><circle cx="12" cy="12" r="1"/>',
};
const glyph = (id, cls = '') => `<span class="glyph ${cls}" style="background:${APPS[id].bg}"><svg viewBox="0 0 24 24">${P[APPS[id].icon]}</svg></span>`;

/* ---------------- Notifications ---------------- */
function notify(title, body = '', app) {
  const n = document.createElement('div');
  n.className = 'note';
  n.innerHTML = `<b>${esc(title)}</b><small>${esc(body)}</small>`;
  n.onclick = () => { n.remove(); if (app) openApp(app); };
  $('#notes').prepend(n);
  setTimeout(() => n.remove(), 5200);
  beep(880, .06);
}

/* ---------------- Sound ---------------- */
let AC;
const ac = () => (AC ||= new (window.AudioContext || window.webkitAudioContext)());
function beep(f = 660, d = .08, type = 'sine', vol = .05) {
  try {
    const c = ac(), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d);
    o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + d);
  } catch {}
}

/* ---------------- Money & heat ---------------- */
function addCash(a, label) {
  S.cash += a;
  S.history.unshift({ t: label, a, d: S.day });
  S.history = S.history.slice(0, 60);
  save(); refreshTray(); refreshApps('bank');
}
function setWanted(n) {
  S.wanted = Math.max(0, Math.min(5, n));
  save(); refreshTray(); refreshApps('scanner');
}
function refreshTray() {
  $('#trayCash').textContent = money(S.cash);
  $('#trayStars').innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="${i < S.wanted ? '' : 'off'}">★</span>`).join('');
  const h = Math.floor(S.min / 60) % 24, m = S.min % 60;
  $('#trayClock').textContent = `Day ${S.day} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
const clockStr = () => $('#trayClock').textContent;

/* ---------------- Window manager ---------------- */
let Z = 10, wid = 0;
const wins = new Map(); // winId -> {app, el}

function openApp(id, arg) {
  closeStart();
  const app = APPS[id];
  if (!app) return;
  for (const [k, w] of wins) if (w.app === id && !app.multi) { w.el.classList.remove('hidden'); focus(k); if (arg && w.go) w.go(arg); return; }
  const k = 'w' + (++wid);
  const el = document.createElement('div');
  el.className = 'win';
  const W = Math.min(app.w || 720, innerWidth - 20), H = Math.min(app.h || 480, innerHeight - 70);
  const off = (wins.size % 6) * 28;
  Object.assign(el.style, { width: W + 'px', height: H + 'px', left: Math.max(6, (innerWidth - W) / 2 - 80 + off) + 'px', top: Math.max(6, (innerHeight - 44 - H) / 2 - 30 + off) + 'px' });
  el.innerHTML = `<div class="titlebar">${glyph(id)}<b>${esc(app.name)}</b>
    <button data-a="min" aria-label="Minimize">—</button><button data-a="max" aria-label="Maximize">▢</button><button class="x" data-a="close" aria-label="Close">✕</button></div>
    <div class="wbody"></div><div class="resize"></div>`;
  $('#windows').append(el);
  const rec = { app: id, el, body: $('.wbody', el) };
  wins.set(k, rec);
  dragify(el, k); focus(k);
  el.addEventListener('pointerdown', () => focus(k));
  $('.titlebar', el).addEventListener('dblclick', () => el.classList.toggle('max'));
  $('.titlebar', el).addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'close') closeWin(k);
    if (a === 'min') { el.classList.add('hidden'); renderTasks(); }
    if (a === 'max') el.classList.toggle('max');
  });
  app.open(rec, arg);
  renderTasks();
  beep(520, .05, 'triangle');
}
function closeWin(k) {
  const w = wins.get(k); if (!w) return;
  w.onclose?.(); w.el.remove(); wins.delete(k); renderTasks();
}
function focus(k) {
  for (const [kk, w] of wins) w.el.classList.toggle('focused', kk === k);
  const w = wins.get(k); if (w) w.el.style.zIndex = ++Z;
  renderTasks();
}
function dragify(el, k) {
  const tb = $('.titlebar', el), rz = $('.resize', el);
  tb.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || el.classList.contains('max')) return;
    const sx = e.clientX - el.offsetLeft, sy = e.clientY - el.offsetTop;
    const mv = ev => { el.style.left = Math.min(innerWidth - 80, Math.max(-el.offsetWidth + 80, ev.clientX - sx)) + 'px'; el.style.top = Math.min(innerHeight - 80, Math.max(0, ev.clientY - sy)) + 'px'; };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });
  rz.addEventListener('pointerdown', e => {
    e.stopPropagation();
    const sw = el.offsetWidth - e.clientX, sh = el.offsetHeight - e.clientY;
    const mv = ev => { el.style.width = Math.max(300, ev.clientX + sw) + 'px'; el.style.height = Math.max(200, ev.clientY + sh) + 'px'; };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });
}
function renderTasks() {
  let top = null, tz = -1;
  for (const [k, w] of wins) if (!w.el.classList.contains('hidden') && +w.el.style.zIndex > tz) { tz = +w.el.style.zIndex; top = k; }
  $('#tasks').innerHTML = [...wins].map(([k, w]) => `<button class="task ${k === top ? 'on' : ''}" data-k="${k}">${glyph(w.app)}<span>${esc(APPS[w.app].name)}</span></button>`).join('');
}
$('#tasks').addEventListener('click', e => {
  const k = e.target.closest('.task')?.dataset.k; if (!k) return;
  const w = wins.get(k);
  if (w.el.classList.contains('hidden')) { w.el.classList.remove('hidden'); focus(k); }
  else if (w.el.classList.contains('focused')) { w.el.classList.add('hidden'); renderTasks(); }
  else focus(k);
});
function refreshApps(id) { for (const w of wins.values()) if (w.app === id) w.render?.(); }

/* ---------------- Start menu ---------------- */
function renderStart(q = '') {
  $('#startApps').innerHTML = Object.entries(APPS).filter(([, a]) => a.name.toLowerCase().includes(q.toLowerCase()))
    .map(([id, a]) => `<button class="dicon" data-app="${id}">${glyph(id)}<span>${esc(a.name)}</span></button>`).join('');
}
const closeStart = () => $('#startMenu').classList.add('hidden');
$('#startBtn').onclick = e => { e.stopPropagation(); const m = $('#startMenu'); m.classList.toggle('hidden'); if (!m.classList.contains('hidden')) { renderStart(); $('#startSearch').value = ''; $('#startSearch').focus(); } };
$('#startSearch').oninput = e => renderStart(e.target.value);
$('#startSearch').onkeydown = e => { if (e.key === 'Enter') $('#startApps .dicon')?.click(); };
$('#startApps').onclick = e => { const a = e.target.closest('[data-app]')?.dataset.app; if (a) openApp(a); };
document.addEventListener('pointerdown', e => { if (!e.target.closest('#startMenu,#startBtn')) closeStart(); });
$('#lockBtn').onclick = () => { closeStart(); $('#desktop').classList.add('hidden'); $('#login').classList.remove('hidden'); $('#pw').value = ''; $('#pw').focus(); };
$('#powerBtn').onclick = () => { closeStart(); for (const k of [...wins.keys()]) closeWin(k); $('#desktop').classList.add('hidden'); runBoot(); };

/* ================= APPS ================= */

/* ---- Mail & jobs data ---- */
const CONTACTS = {
  dolores: { name: 'Dolores Vance', from: 'dolores@saltmarsh.biz' },
  kip: { name: 'Kip "Wires" Okafor', from: 'kip@burnerbox.net' },
  manny: { name: 'Manny Delacruz', from: 'manny@sunwave.autos' },
  bank: { name: 'Sunbank Alerts', from: 'alerts@sunbank.com' },
};
const JOB_POOL = [
  { id: 'j1', who: 'dolores', title: 'Boat at Pelican Marina', desc: 'A speedboat is sitting at Pelican Marina with the keys in it. Bring it to the dry dock in Saltmarsh. Quiet is better.', pay: 22000, risk: 2, x: .74, y: .62 },
  { id: 'j2', who: 'kip', title: 'Server room at Halcyon Tower', desc: 'I need you inside Halcyon Tower for ten minutes. Plug in the stick I left in your mailbox and walk out.', pay: 35000, risk: 3, x: .48, y: .38 },
  { id: 'j3', who: 'manny', title: 'Repo run: two coupes', desc: 'Two coupes, two owners who stopped paying. Addresses are in Coral Heights. Drop them at my lot.', pay: 14000, risk: 1, x: .3, y: .55 },
  { id: 'j4', who: 'dolores', title: 'Armored van on Causeway 9', desc: 'Armored van crosses Causeway 9 at dusk. You will need a crew and a fast car.', pay: 90000, risk: 4, x: .62, y: .2 },
  { id: 'j5', who: 'kip', title: 'Swap the plates', desc: 'Swap the plates on a sedan in the Everglow parking deck. Easy money, keep your head down.', pay: 6500, risk: 1, x: .22, y: .3 },
  { id: 'j6', who: 'manny', title: 'Swamp road delivery', desc: 'A truck needs to get through the swamp road before morning. Do not open the back.', pay: 28000, risk: 2, x: .14, y: .74 },
];
function seedMail() {
  if (S.mail.length) return;
  S.mail = [
    { id: 'm0', who: 'bank', subj: 'Welcome to Sunbank Online', body: 'Your account is active. Use the Sunbank app on your desktop to view balances and send transfers.', read: false, d: 1 },
    { id: 'm1', who: 'dolores', subj: 'Work, if you want it', body: 'You did good last time. I have a boat that needs a new owner. Details attached.', job: 'j1', read: false, d: 1 },
    { id: 'm2', who: 'manny', subj: 'New stock on the lot', body: 'Fresh cars came in on Tuesday. Check sunwave.autos before they are gone. Also, I have repo work.', job: 'j3', read: false, d: 1 },
  ];
  save();
}
function newMailJob() {
  const have = new Set(S.mail.map(m => m.job).filter(Boolean));
  const j = JOB_POOL.find(j => !have.has(j.id));
  if (!j) return;
  const subjects = ['Got something for you', 'Call me. Actually, read this.', 'Quick job', 'You free tonight?'];
  S.mail.unshift({ id: 'm' + Date.now(), who: j.who, subj: pick(subjects), body: j.desc, job: j.id, read: false, d: S.day });
  save(); refreshApps('mail'); notify('New mail · ' + CONTACTS[j.who].name, j.title, 'mail');
}

const APPS = {
mail: {
  name: 'Mail', icon: 'mail', bg: 'linear-gradient(135deg,#2f80ff,#19d3c5)', w: 760, h: 480,
  open(w) {
    w.sel = S.mail[0]?.id;
    w.render = () => {
      const m = S.mail.find(x => x.id === w.sel);
      const job = m?.job && JOB_POOL.find(j => j.id === m.job);
      const accepted = job && (S.activeJobs.includes(job.id) || S.jobsDone.includes(job.id));
      w.body.innerHTML = `<div class="split"><aside>${S.mail.map(x => `<div class="mail-item ${x.read ? '' : 'unread'} ${x.id === w.sel ? 'sel' : ''}" data-id="${x.id}"><b>${esc(CONTACTS[x.who].name)}</b><small>${esc(x.subj)}</small></div>`).join('') || '<p class="pad muted">Inbox empty</p>'}</aside>
      <div class="pad">${m ? `<h2 style="margin:0 0 4px">${esc(m.subj)}</h2><p class="muted" style="margin:0 0 16px">${esc(CONTACTS[m.who].name)} &lt;${esc(CONTACTS[m.who].from)}&gt; · Day ${m.d}</p><p style="max-width:60ch">${esc(m.body)}</p>
        ${job ? `<div class="card" style="margin-top:16px"><div class="row"><b style="flex:1">${esc(job.title)}</b><span class="tag">Pays ${money(job.pay)}</span><span class="tag">Heat ${'★'.repeat(job.risk)}</span></div>
          <div class="row" style="margin-top:12px">${accepted ? '<span class="muted">Job accepted. Open Contracts to run it.</span><button data-go="jobs">Open Contracts</button>' : '<button class="primary" data-accept="' + job.id + '">Accept job</button><button class="ghost" data-del="' + m.id + '">Decline</button>'}</div></div>` : ''}` : '<p class="muted">Select a message</p>'}</div></div>`;
    };
    w.body.onclick = e => {
      const it = e.target.closest('.mail-item');
      if (it) { w.sel = it.dataset.id; const m = S.mail.find(x => x.id === w.sel); if (m) m.read = true; save(); w.render(); }
      const a = e.target.dataset.accept;
      if (a) { S.activeJobs.push(a); save(); w.render(); refreshApps('jobs'); refreshApps('map'); notify('Job accepted', JOB_POOL.find(j => j.id === a).title, 'jobs'); }
      if (e.target.dataset.del) { S.mail = S.mail.filter(x => x.id !== e.target.dataset.del); w.sel = S.mail[0]?.id; save(); w.render(); }
      if (e.target.dataset.go) openApp(e.target.dataset.go);
    };
    const m = S.mail.find(x => x.id === w.sel); if (m) { m.read = true; save(); }
    w.render();
  }
},

jobs: {
  name: 'Contracts', icon: 'jobs', bg: 'linear-gradient(135deg,#ff3d7f,#ff8a3d)', w: 680, h: 500,
  open(w) {
    w.render = () => {
      if (w.running) return;
      const act = S.activeJobs.map(id => JOB_POOL.find(j => j.id === id));
      w.body.innerHTML = `<div class="pad"><h2 style="margin:0">Active contracts</h2><p class="muted">Accept work from Mail. Pick an approach, then run it. Loud pays more and brings more heat.</p>
      <div class="list">${act.map(j => `<div class="item"><div class="grow"><b>${esc(j.title)}</b><br><small class="muted">${esc(CONTACTS[j.who].name)} · ${money(j.pay)} · ${'★'.repeat(j.risk)}</small></div>
        <button class="ghost" data-map="${j.id}">Map</button><button data-run="${j.id}" data-mode="quiet">Quiet</button><button class="primary" data-run="${j.id}" data-mode="loud">Loud</button></div>`).join('') || '<p class="muted">No active contracts. Check your mail.</p>'}</div>
      <h3>Completed</h3><div class="list">${S.jobsDone.map(id => `<div class="item"><span class="grow">${esc(JOB_POOL.find(j => j.id === id).title)}</span><span class="tag pos">Done</span></div>`).join('') || '<p class="muted">Nothing yet.</p>'}</div></div>`;
    };
    w.body.onclick = e => {
      if (e.target.dataset.map) openApp('map', e.target.dataset.map);
      const id = e.target.dataset.run; if (!id) return;
      const j = JOB_POOL.find(x => x.id === id), loud = e.target.dataset.mode === 'loud';
      w.running = true;
      const steps = loud ? ['Gearing up', 'Driving to the spot', 'Going in loud', 'Grabbing the goods', 'Losing the cops'] : ['Scouting the area', 'Waiting for the window', 'Slipping in', 'Taking the goods', 'Walking away calmly'];
      w.body.innerHTML = `<div class="pad" style="display:grid;gap:14px;align-content:center;height:100%"><h2 style="margin:0">${esc(j.title)}</h2><div class="bar"><i id="jb"></i></div><p id="jl" class="muted"></p></div>`;
      let i = 0;
      const tick = setInterval(() => {
        if (!w.el.isConnected) return clearInterval(tick);
        $('#jl', w.body).textContent = steps[i] + '…';
        $('#jb', w.body).style.width = ((i + 1) / steps.length * 100) + '%';
        beep(300 + i * 80, .05, 'square', .03);
        if (++i > steps.length) {
          clearInterval(tick); w.running = false;
          const chance = loud ? .7 : .85 - j.risk * .05;
          S.activeJobs = S.activeJobs.filter(x => x !== id);
          if (Math.random() < chance) {
            const pay = Math.round(j.pay * (loud ? 1.35 : 1));
            S.jobsDone.push(id);
            addCash(pay, 'Payment · ' + CONTACTS[j.who].name);
            setWanted(S.wanted + (loud ? j.risk : Math.max(0, j.risk - 2)));
            notify('Job complete', `${j.title} · +${money(pay)}`, 'bank');
            news(`Police seek suspects after incident: ${j.title.toLowerCase()}`);
          } else {
            setWanted(S.wanted + j.risk + 1);
            S.mail.unshift({ id: 'm' + Date.now(), who: j.who, subj: 'What happened?', body: 'That went badly. You still owe me. Lay low, then call me.', read: false, d: S.day });
            notify('Job failed', 'The cops showed up early.', 'scanner');
            S.activeJobs.push(id);
          }
          save(); w.render(); refreshApps('mail'); refreshApps('map');
        }
      }, 900);
    };
    w.render();
  }
},

bank: {
  name: 'Sunbank', icon: 'bank', bg: 'linear-gradient(135deg,#11b37a,#19d3c5)', w: 640, h: 520,
  open(w) {
    w.render = () => {
      w.body.innerHTML = `<div class="pad" style="display:grid;gap:16px">
      <div class="card" style="background:linear-gradient(135deg,#0e7d5c,#155e75)"><div class="muted">Checking ·· 4417</div><div class="big">${money(S.cash)}</div></div>
      <form class="card row" id="tx"><b style="width:100%">Send money</b>
        <select id="to">${Object.entries(CONTACTS).filter(([k]) => k !== 'bank').map(([k, c]) => `<option value="${k}">${esc(c.name)}</option>`).join('')}</select>
        <input id="amt" type="number" min="1" placeholder="Amount" style="width:130px"><button class="primary">Send</button></form>
      <div><b>Recent activity</b><table style="margin-top:6px"><tr><th>Day</th><th>Description</th><th style="text-align:right">Amount</th></tr>
      ${S.history.map(h => `<tr><td>${h.d}</td><td>${esc(h.t)}</td><td style="text-align:right" class="${h.a < 0 ? 'neg' : 'pos'}">${h.a < 0 ? '' : '+'}${money(h.a)}</td></tr>`).join('')}</table></div></div>`;
      $('#tx', w.body).onsubmit = e => {
        e.preventDefault();
        const a = Math.floor(+$('#amt', w.body).value), to = $('#to', w.body).value;
        if (!(a > 0)) return notify('Sunbank', 'Enter an amount.');
        if (a > S.cash) return notify('Sunbank', 'Insufficient funds.');
        addCash(-a, 'Transfer to ' + CONTACTS[to].name);
        notify('Transfer sent', `${money(a)} to ${CONTACTS[to].name}`);
        if (to === 'dolores' && a >= 5000 && S.wanted) { setWanted(S.wanted - 2); notify('Dolores', 'I made some calls. Heat is down.'); }
      };
    };
    w.render();
  }
},

stocks: {
  name: 'Coral Exchange', icon: 'stocks', bg: 'linear-gradient(135deg,#7b2ff7,#ff3d7f)', w: 760, h: 520,
  open(w) {
    w.sel = w.sel || STOCKS[0].sym;
    w.render = () => {
      const s = STOCKS.find(x => x.sym === w.sel), own = S.portfolio[s.sym] || 0;
      const worth = STOCKS.reduce((t, x) => t + (S.portfolio[x.sym] || 0) * x.p, 0);
      w.body.innerHTML = `<div class="split"><aside>${STOCKS.map(x => { const ch = (x.p / x.h[0] - 1) * 100; return `<div class="mail-item ${x.sym === w.sel ? 'sel' : ''}" data-s="${x.sym}"><div class="row"><b style="flex:1">${x.sym}</b><span>${x.p.toFixed(2)}</span></div><small><span class="${ch < 0 ? 'neg' : 'pos'}">${ch.toFixed(1)}%</span> · ${esc(x.name)}</small></div>`; }).join('')}
        <div class="pad muted">Portfolio: <b style="color:#fff">${money(worth)}</b></div></aside>
        <div class="pad" style="display:grid;gap:12px;grid-template-rows:auto minmax(160px,1fr) auto">
          <div><h2 style="margin:0">${esc(s.name)} <span class="muted">${s.sym}</span></h2><div class="big">$${s.p.toFixed(2)}</div></div>
          <canvas id="ch" style="width:100%;height:100%"></canvas>
          <div class="row"><span>You own <b>${own}</b> shares</span><input id="q" type="number" min="1" value="10" style="width:90px"><button class="primary" data-b="buy">Buy</button><button data-b="sell">Sell</button></div>
        </div></div>`;
      drawChart($('#ch', w.body), s.h);
    };
    w.body.onclick = e => {
      const it = e.target.closest('[data-s]'); if (it) { w.sel = it.dataset.s; w.render(); }
      const b = e.target.dataset.b; if (!b) return;
      const s = STOCKS.find(x => x.sym === w.sel), q = Math.floor(+$('#q', w.body).value) || 0, own = S.portfolio[s.sym] || 0;
      if (q <= 0) return;
      if (b === 'buy') { const c = q * s.p; if (c > S.cash) return notify('Coral Exchange', 'Not enough cash.'); S.portfolio[s.sym] = own + q; addCash(-c, `Bought ${q} ${s.sym}`); }
      else { if (q > own) return notify('Coral Exchange', `You only own ${own} shares.`); S.portfolio[s.sym] = own - q; addCash(q * s.p, `Sold ${q} ${s.sym}`); }
      w.render();
    };
    w.render();
  }
},

map: {
  name: 'Map', icon: 'map', bg: 'linear-gradient(135deg,#0f9bd7,#2ec4b6)', w: 760, h: 540,
  open(w, focusJob) {
    w.body.innerHTML = `<div class="map-wrap"><canvas></canvas><div class="map-info" id="mi">Click anywhere to set a waypoint</div></div>`;
    const cv = $('canvas', w.body);
    w.wp = null;
    w.go = id => { const j = JOB_POOL.find(x => x.id === id); if (j) { w.wp = { x: j.x, y: j.y, label: j.title }; w.render(); } };
    w.render = () => drawMap(cv, w);
    cv.onclick = e => { const r = cv.getBoundingClientRect(); w.wp = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, label: 'Waypoint' }; beep(990, .05); w.render(); };
    w.ro = new ResizeObserver(() => w.render()); w.ro.observe(cv);
    w.onclose = () => w.ro.disconnect();
    if (focusJob) w.go(focusJob);
  }
},

browser: {
  name: 'Surf', icon: 'web', bg: 'linear-gradient(135deg,#ff8a3d,#ffd56b)', w: 820, h: 560,
  open(w, url) {
    w.body.innerHTML = `<div class="browser"><form class="urlbar"><button type="button" data-nav="back">‹</button><button type="button" data-nav="home">⌂</button><input id="u"><button>Go</button></form><div class="page"></div></div>`;
    const page = $('.page', w.body), u = $('#u', w.body);
    w.stack = [];
    w.go = (to, push = true) => {
      to = to.replace(/^https?:\/\//, '').replace(/\/$/, '');
      if (push && w.cur) w.stack.push(w.cur);
      w.cur = to; u.value = 'https://' + to;
      page.innerHTML = (SITES[to] || SITES['404'])(to);
      page.scrollTop = 0;
    };
    w.render = () => w.go(w.cur, false);
    $('.urlbar', w.body).onsubmit = e => { e.preventDefault(); w.go(u.value.trim()); };
    w.body.onclick = e => {
      const n = e.target.dataset.nav;
      if (n === 'back' && w.stack.length) w.go(w.stack.pop(), false);
      if (n === 'home') w.go('surf.home');
      const l = e.target.dataset.link; if (l) w.go(l);
      const car = e.target.dataset.car;
      if (car) { const c = CARS.find(x => x.id === car); if (c.price > S.cash) return notify('Sunwave Autos', 'Your card was declined.'); addCash(-c.price, 'Sunwave Autos · ' + c.name); S.garage.push({ id: 'g' + Date.now(), name: c.name, color: c.color, value: c.price }); save(); refreshApps('garage'); notify('Purchase complete', c.name + ' is waiting in your garage.', 'garage'); }
      const pr = e.target.dataset.prop;
      if (pr) { const p = PROPS.find(x => x.id === pr); if (S.props.includes(pr)) return; if (p.price > S.cash) return notify('Palm Realty', 'Financing declined.'); addCash(-p.price, 'Palm Realty · ' + p.name); S.props.push(pr); save(); w.render(); notify('Property purchased', `${p.name} earns ${money(p.income)} per day.`); }
    };
    w.go(url || 'surf.home');
  }
},

radio: {
  name: 'Radio', icon: 'radio', bg: 'linear-gradient(135deg,#ff3d7f,#7b2ff7)', w: 460, h: 440,
  open(w) {
    w.render = () => {
      w.body.innerHTML = `<div class="pad list">${STATIONS.map((s, i) => `<div class="station ${radio.on === i ? 'on' : ''}" data-i="${i}"><span class="glyph" style="background:${s.c}">${s.f}</span><div><b>${esc(s.name)}</b><br><small class="muted">${esc(s.desc)}</small></div><span class="eq"><i></i><i></i><i></i><i></i></span></div>`).join('')}
      <div class="row" style="margin-top:8px"><button data-off>Radio off</button><span class="muted">Volume</span><input type="range" id="vol" min="0" max="100" value="${radio.vol * 100}" style="flex:1"></div></div>`;
      $('#vol', w.body).oninput = e => { radio.vol = e.target.value / 100; if (radio.g) radio.g.gain.value = radio.vol * .25; };
    };
    w.body.onclick = e => {
      if (e.target.closest('[data-off]')) { radioStop(); w.render(); return; }
      const st = e.target.closest('.station'); if (st) { radioPlay(+st.dataset.i); w.render(); }
    };
    w.render();
  }
},

garage: {
  name: 'Garage', icon: 'garage', bg: 'linear-gradient(135deg,#444c6b,#8a93b8)', w: 600, h: 440,
  open(w) {
    w.render = () => {
      w.body.innerHTML = `<div class="pad"><h2 style="margin-top:0">Coral Heights garage · ${S.garage.length}/10</h2><div class="list">${S.garage.map(c => `<div class="item"><svg viewBox="0 0 64 28" width="72"><path d="M4 20l6-9h26l10 7h12v6H4z" fill="${esc(c.color)}"/><circle cx="16" cy="24" r="4" fill="#111"/><circle cx="48" cy="24" r="4" fill="#111"/><path d="M14 12h10v6H12zM27 12h8l6 5H27z" fill="#bde"/></svg><div class="grow"><b>${esc(c.name)}</b><br><small class="muted">Worth ${money(c.value)}</small></div><button data-deliver="${c.id}">Deliver</button><button class="ghost" data-sell="${c.id}">Sell ${money(c.value * .6)}</button></div>`).join('') || '<p class="muted">Empty. Visit sunwave.autos in Surf.</p>'}</div>
      <p><button data-link>Browse Sunwave Autos</button></p></div>`;
    };
    w.body.onclick = e => {
      const d = e.target.dataset;
      if (d.deliver) notify('Valet', S.garage.find(c => c.id === d.deliver).name + ' is parked out front.');
      if (d.sell) { const c = S.garage.find(x => x.id === d.sell); S.garage = S.garage.filter(x => x !== c); addCash(c.value * .6, 'Sold ' + c.name); save(); w.render(); }
      if ('link' in d) openApp('browser', 'sunwave.autos');
    };
    w.render();
  }
},

scanner: {
  name: 'Police Scanner', icon: 'scanner', bg: 'linear-gradient(135deg,#1f3fff,#e0245e)', w: 520, h: 420,
  open(w) {
    w.log = w.log || [];
    w.render = () => {
      w.body.innerHTML = `<div class="pad" style="display:grid;gap:12px"><div class="card row"><div class="grow"><div class="muted">Your heat</div><div class="big" style="color:#ffd56b">${'★'.repeat(S.wanted)}<span style="opacity:.25">${'★'.repeat(5 - S.wanted)}</span></div></div><div class="muted" style="max-width:24ch">Heat drops by one star every few in-game hours while you lie low.</div></div>
      <div class="term" style="height:220px;border-radius:10px">${w.log.map(l => `<div>${esc(l)}</div>`).join('') || 'Listening…'}</div></div>`;
    };
    w.timer = setInterval(() => {
      const calls = S.wanted ? ['All units, suspect vehicle last seen heading toward Causeway 9.', 'Air unit on station over Coral Heights.', 'Roadblock set at Everglow and 4th.', 'Suspect is considered armed. Approach with caution.'] : ['Noise complaint, Saltmarsh trailer park.', 'Unit 12, traffic stop on Ocean Drive South.', 'Shoplifting call at the Pelican Mart, suspect on foot.', 'Lost tourist at the pier, no further action.'];
      w.log.unshift(`[${clockStr().split('· ')[1]}] ${pick(calls)}`); w.log = w.log.slice(0, 12); w.render();
    }, 3500);
    w.onclose = () => clearInterval(w.timer);
    w.render();
  }
},

term: {
  name: 'Terminal', icon: 'term', bg: 'linear-gradient(135deg,#111,#3a3a3a)', w: 640, h: 400, multi: true,
  open(w) {
    w.body.innerHTML = `<div class="term"><div id="out">SunsetOS shell 2.6 · type <b>help</b></div><div class="in"><span>rico@safehouse:~$</span><input id="cmd" spellcheck="false" autocomplete="off"></div></div>`;
    const out = $('#out', w.body), inp = $('#cmd', w.body), hist = []; let hi = 0;
    const print = (t, cls = '') => { const d = document.createElement('div'); d.className = cls; d.textContent = t; out.append(d); w.body.firstChild.scrollTop = 1e9; };
    w.body.onclick = () => inp.focus();
    inp.onkeydown = e => {
      if (e.key === 'ArrowUp') { inp.value = hist[--hi] ?? inp.value; return; }
      if (e.key === 'ArrowDown') { inp.value = hist[++hi] ?? ''; return; }
      if (e.key !== 'Enter') return;
      const line = inp.value.trim(); inp.value = ''; print('rico@safehouse:~$ ' + line);
      if (!line) return; hist.push(line); hi = hist.length;
      const [c, ...a] = line.split(/\s+/);
      const cmds = {
        help: () => print('help, ls, cat <file>, whoami, date, cash, heat, open <app>, wall <sunset|night|beach|grid>, clear, reboot\nThere are also a few codes the dev team forgot to remove.'),
        ls: () => print('notes.txt  contacts.csv  safehouse.cfg  .stash'),
        cat: () => print({ 'notes.txt': S.notes, 'contacts.csv': Object.values(CONTACTS).map(c => c.name + ',' + c.from).join('\n'), 'safehouse.cfg': 'location=Coral Heights\nalarm=on\ngarage_slots=10', '.stash': 'Under the third floorboard: $2,000. Try "stash".' }[a[0]] || 'cat: ' + (a[0] || '') + ': no such file', a[0] ? '' : 'err'),
        whoami: () => print('rico · owner of a small "import business"'),
        date: () => print(clockStr()),
        cash: () => print(money(S.cash)),
        heat: () => print('Wanted level: ' + S.wanted + '/5'),
        open: () => { const id = Object.keys(APPS).find(k => k === a[0] || APPS[k].name.toLowerCase().startsWith((a[0] || '').toLowerCase())); id && a[0] ? (openApp(id), print('opening ' + APPS[id].name)) : print('open: unknown app', 'err'); },
        wall: () => { if (WALLS[a[0]]) { setWall(a[0]); print('wallpaper set'); } else print('wall: try ' + Object.keys(WALLS).join(', '), 'err'); },
        clear: () => { out.innerHTML = ''; },
        reboot: () => $('#powerBtn').click(),
        stash: () => { if (S.stash) return print('Already taken.', 'err'); S.stash = 1; addCash(2000, 'Floorboard stash'); print('+$2,000'); },
        motherlode: () => { addCash(250000, 'Offshore wire'); print('Wire received: +$250,000'); },
        lowkey: () => { setWanted(0); print('Heat cleared.'); },
        bringit: () => { setWanted(5); print('Every cop in the county is on their way.'); },
        speedrun: () => { S.min += 360; refreshTray(); print('Skipped 6 hours.'); },
      };
      (cmds[c.toLowerCase()] || (() => print(c + ': command not found', 'err')))();
    };
    setTimeout(() => inp.focus(), 50);
  }
},

notes: {
  name: 'Notes', icon: 'notes', bg: 'linear-gradient(135deg,#ffd56b,#ffb347)', w: 460, h: 420,
  open(w) {
    w.body.innerHTML = `<textarea style="width:100%;height:100%;border:0;border-radius:0;resize:none;background:#fff8dd;color:#2a1a00;font:15px/1.6 Inter;padding:16px"></textarea>`;
    const t = $('textarea', w.body); t.value = S.notes;
    t.oninput = () => { S.notes = t.value; save(); };
  }
},

settings: {
  name: 'Settings', icon: 'settings', bg: 'linear-gradient(135deg,#5d6b8a,#2a3350)', w: 560, h: 520,
  open(w) {
    w.render = () => {
      w.body.innerHTML = `<div class="pad" style="display:grid;gap:18px">
      <div><b>Wallpaper</b><div class="swatches" style="margin-top:8px">${Object.entries(WALLS).map(([k, v]) => `<button class="swatch ${S.wall === k ? 'on' : ''}" data-wall="${k}" style="background:${v}" title="${k}"></button>`).join('')}</div></div>
      <div><b>Accent colour</b><div class="swatches" style="margin-top:8px">${['#ff3d7f', '#19d3c5', '#ffb347', '#7b2ff7', '#2f80ff'].map(c => `<button class="swatch ${S.accent === c ? 'on' : ''}" data-acc="${c}" style="background:${c};width:44px;height:44px;border-radius:50%"></button>`).join('')}</div></div>
      <div class="card"><b>About this computer</b><table style="margin-top:6px"><tr><td>System</td><td>SunsetOS 2.6 "Riptide"</td></tr><tr><td>Owner</td><td>Rico</td></tr><tr><td>Location</td><td>Coral Heights safehouse, Port Solara</td></tr><tr><td>Properties</td><td>${S.props.length}</td></tr><tr><td>Jobs done</td><td>${S.jobsDone.length}</td></tr></table></div>
      <div class="row"><button class="ghost" data-reset>Reset save data</button><span class="muted">Clears money, mail and progress.</span></div></div>`;
    };
    w.body.onclick = e => {
      const d = e.target.dataset;
      if (d.wall) { setWall(d.wall); w.render(); }
      if (d.acc) { S.accent = d.acc; applyAccent(); save(); w.render(); }
      if ('reset' in d) {
        if (w.confirm) { try { localStorage.removeItem(SAVE); } catch {} S = fresh(); seedMail(); applyAccent(); setWall(S.wall); refreshTray(); for (const k of [...wins.keys()]) closeWin(k); notify('Save reset', 'Fresh start.'); }
        else { w.confirm = 1; e.target.textContent = 'Click again to confirm'; }
      }
    };
    w.render();
  }
},
};

/* ---------------- Stocks data ---------------- */
const STOCKS = [
  ['HLCY', 'Halcyon Tech', 142], ['SUNB', 'Sunbank Holdings', 61], ['GATR', 'Gator Energy', 23], ['PLMR', 'Palm Realty', 88],
  ['SWAV', 'Sunwave Autos', 37], ['FIZZ', 'Fizzwave Soda', 12], ['PELI', 'Pelican Marine', 54],
].map(([sym, name, p]) => ({ sym, name, p, h: Array.from({ length: 60 }, () => p) }));
STOCKS.forEach(s => { for (let i = 0; i < 60; i++) { s.p = Math.max(1, s.p * (1 + rand(-.025, .026))); s.h.push(s.p); s.h.shift(); } });
function drawChart(cv, h) {
  const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1;
  cv.width = r.width * d; cv.height = r.height * d;
  const x = cv.getContext('2d'); x.scale(d, d);
  const W = r.width, H = r.height, mn = Math.min(...h), mx = Math.max(...h), up = h.at(-1) >= h[0];
  const pt = (v, i) => [i / (h.length - 1) * W, H - 6 - (v - mn) / (mx - mn || 1) * (H - 12)];
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, up ? '#7dffb055' : '#ff7d9b55'); g.addColorStop(1, 'transparent');
  x.beginPath(); h.forEach((v, i) => x.lineTo(...pt(v, i))); x.lineTo(W, H); x.lineTo(0, H); x.fillStyle = g; x.fill();
  x.beginPath(); h.forEach((v, i) => x.lineTo(...pt(v, i))); x.strokeStyle = up ? '#7dffb0' : '#ff7d9b'; x.lineWidth = 2; x.stroke();
}

/* ---------------- Map ---------------- */
const DISTRICTS = [['Everglow', .24, .28], ['Halcyon Tower', .48, .36], ['Coral Heights', .32, .52], ['Pelican Marina', .74, .6], ['Saltmarsh', .16, .72], ['Causeway 9', .64, .18], ['Ocean Drive', .58, .74]];
function drawMap(cv, w) {
  const r = cv.getBoundingClientRect(); if (!r.width) return;
  const d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d;
  const x = cv.getContext('2d'); x.scale(d, d);
  const W = r.width, H = r.height, cx = W * .46, cy = H * .5, R = Math.min(W, H) * .44;
  x.fillStyle = '#0b3558'; x.fillRect(0, 0, W, H);
  // water ripples
  x.strokeStyle = '#ffffff0d'; for (let i = 0; i < H; i += 14) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i + 6); x.stroke(); }
  // island
  const shape = a => R * (1 + .18 * Math.sin(a * 3 + 1) + .1 * Math.sin(a * 7) + .06 * Math.cos(a * 11));
  x.beginPath(); for (let a = 0; a <= Math.PI * 2 + .01; a += .05) x.lineTo(cx + Math.cos(a) * shape(a) * 1.25, cy + Math.sin(a) * shape(a) * .85);
  x.closePath(); x.fillStyle = '#e9c98a'; x.fill();
  x.save(); x.clip();
  x.beginPath(); for (let a = 0; a <= Math.PI * 2 + .01; a += .05) x.lineTo(cx + Math.cos(a) * (shape(a) - 10) * 1.25, cy + Math.sin(a) * (shape(a) - 10) * .85);
  x.fillStyle = '#2d6b4f'; x.fill();
  // swamp patch
  x.fillStyle = '#3d5a2a'; x.beginPath(); x.ellipse(W * .16, H * .74, W * .1, H * .1, .4, 0, 7); x.fill();
  // roads
  x.strokeStyle = '#2b2f3f'; x.lineWidth = 3;
  for (let i = 1; i < 10; i++) { x.beginPath(); x.moveTo(W * i / 10, 0); x.lineTo(W * i / 10 + 20, H); x.stroke(); x.beginPath(); x.moveTo(0, H * i / 8); x.lineTo(W, H * i / 8 - 14); x.stroke(); }
  x.strokeStyle = '#ffd56b'; x.lineWidth = 4; x.beginPath(); x.moveTo(W * .05, H * .9); x.bezierCurveTo(W * .3, H * .6, W * .5, H * .7, W * .95, H * .3); x.stroke();
  // buildings downtown
  x.fillStyle = '#4a4f6a'; for (let i = 0; i < 40; i++) { const bx = W * (.38 + Math.sin(i * 12.9) * .12), by = H * (.36 + Math.cos(i * 7.7) * .1); x.fillRect(bx, by, 8, 8); }
  x.restore();
  // causeway to mainland
  x.strokeStyle = '#ffd56b'; x.lineWidth = 3; x.setLineDash([8, 6]); x.beginPath(); x.moveTo(W * .64, H * .18); x.lineTo(W, H * .02); x.stroke(); x.setLineDash([]);
  // labels
  x.font = '600 12px Inter'; x.textAlign = 'center';
  DISTRICTS.forEach(([n, px, py]) => { x.fillStyle = '#000a'; x.fillText(n, W * px + 1, H * py + 1); x.fillStyle = '#fff'; x.fillText(n, W * px, H * py); });
  // job blips
  S.activeJobs.forEach(id => { const j = JOB_POOL.find(q => q.id === id); x.fillStyle = '#ff3d7f'; x.beginPath(); x.arc(W * j.x, H * j.y + 14, 7, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = '800 10px Inter'; x.fillText('$', W * j.x, H * j.y + 18); });
  // player (safehouse)
  const p = [W * .32, H * .52 + 16];
  x.fillStyle = '#19d3c5'; x.beginPath(); x.moveTo(p[0], p[1] - 9); x.lineTo(p[0] + 7, p[1] + 7); x.lineTo(p[0], p[1] + 3); x.lineTo(p[0] - 7, p[1] + 7); x.fill();
  // waypoint
  const info = $('#mi', w.body);
  if (w.wp) {
    const q = [W * w.wp.x, H * w.wp.y];
    x.strokeStyle = '#ff3d7f'; x.lineWidth = 3; x.setLineDash([2, 6]); x.lineCap = 'round';
    x.beginPath(); x.moveTo(...p); x.lineTo(q[0], p[1]); x.lineTo(...q); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#ff3d7f'; x.beginPath(); x.arc(q[0], q[1], 6, 0, 7); x.fill();
    const km = (Math.abs(w.wp.x - .32) * 9 + Math.abs(w.wp.y - .52) * 6).toFixed(1);
    info.textContent = `${w.wp.label} · ${km} km · about ${Math.max(1, Math.round(km * 1.6))} min drive`;
  }
}

/* ---------------- Browser sites ---------------- */
const CARS = [
  { id: 'c1', name: 'Mako Coupe', price: 18000, color: '#ff3d7f', tag: 'Daily driver' },
  { id: 'c2', name: 'Tarpon GT', price: 64000, color: '#19d3c5', tag: 'Fast on the causeway' },
  { id: 'c3', name: 'Ibis Roadster', price: 92000, color: '#ffb347', tag: 'Top down, sun out' },
  { id: 'c4', name: 'Brute 4x4', price: 41000, color: '#5d6b8a', tag: 'Swamp roads, no problem' },
  { id: 'c5', name: 'Halcyon EV-S', price: 140000, color: '#7b2ff7', tag: 'Silent and very fast' },
  { id: 'c6', name: 'Gatorback Van', price: 12500, color: '#2d6b4f', tag: 'Fits a crew of four' },
];
const PROPS = [
  { id: 'p1', name: 'Saltmarsh Car Wash', price: 75000, income: 1800 },
  { id: 'p2', name: 'Ocean Drive Nightclub', price: 320000, income: 9500 },
  { id: 'p3', name: 'Pelican Marina Slip', price: 140000, income: 3600 },
  { id: 'p4', name: 'Everglow Laundromat', price: 52000, income: 1100 },
];
const NEWS = ['Heat wave grips Port Solara for a ninth straight day', 'Halcyon Tech unveils a phone that is mostly screen', 'Alligator spotted in Everglow parking deck, again', 'City council votes to repaint Causeway 9 pink', 'Pelican Marina hosts annual speedboat regatta'];
function news(h) { NEWS.unshift(h); NEWS.length = Math.min(NEWS.length, 10); refreshApps('browser'); }
const SITES = {
  'surf.home': () => `<div class="site-hero" style="background:linear-gradient(135deg,#ff8a3d,#ff3d7f)"><h2>Surf</h2><p>Where do you want to go?</p></div>
    <div class="site-grid">${[['sunwave.autos', 'Sunwave Autos', 'Cars for every getaway', '#19d3c5'], ['palmrealty.net', 'Palm Realty', 'Businesses that pay you back', '#11b37a'], ['solaranews.com', 'Solara News', 'Headlines from the coast', '#2f80ff']]
      .map(([u, n, d, c]) => `<div class="site-card"><div class="ph" style="background:${c};color:#fff">${n}</div><div class="in"><span>${d}</span><a data-link="${u}">${u}</a></div></div>`).join('')}</div>`,
  'sunwave.autos': () => `<div class="site-hero" style="background:linear-gradient(135deg,#0e1a3a,#19d3c5)"><h2>Sunwave Autos</h2><p>Manny's lot on Ocean Drive. No questions, no refunds. Balance: <b>${money(S.cash)}</b></p></div>
    <div class="site-grid">${CARS.map(c => `<div class="site-card"><div class="ph" style="background:${c.color}22"><svg viewBox="0 0 64 28" width="120"><path d="M4 20l6-9h26l10 7h12v6H4z" fill="${c.color}"/><circle cx="16" cy="24" r="4" fill="#111"/><circle cx="48" cy="24" r="4" fill="#111"/><path d="M14 12h10v6H12zM27 12h8l6 5H27z" fill="#bde"/></svg></div><div class="in"><b>${c.name}</b><small>${c.tag}</small><b>${money(c.price)}</b><button data-car="${c.id}">Buy now</button></div></div>`).join('')}</div>`,
  'palmrealty.net': () => `<div class="site-hero" style="background:linear-gradient(135deg,#0e7d5c,#ffd56b)"><h2>Palm Realty</h2><p>Own a piece of the coast. Businesses pay out every in-game day.</p></div>
    <div class="site-grid">${PROPS.map(p => `<div class="site-card"><div class="ph" style="background:#11b37a22;color:#0e7d5c">${p.name.split(' ')[0]}</div><div class="in"><b>${p.name}</b><small>Earns ${money(p.income)} / day</small><b>${money(p.price)}</b>${S.props.includes(p.id) ? '<span style="color:#0e7d5c;font-weight:700">Owned</span>' : `<button data-prop="${p.id}">Buy</button>`}</div></div>`).join('')}</div>`,
  'solaranews.com': () => `<div class="site-hero" style="background:#2f80ff"><h2>Solara News</h2><p>Day ${S.day} edition</p></div>
    <div style="padding:8px 24px 24px">${NEWS.map((n, i) => `<h3 style="font-size:${i ? 17 : 26}px;margin:18px 0 4px">${esc(n)}</h3><p style="margin:0;color:#665">Port Solara · ${i + 1}h ago</p>`).join('')}</div>`,
  '404': u => `<div style="padding:40px"><h2>Can't reach ${esc(u)}</h2><p>Try <a data-link="sunwave.autos">sunwave.autos</a>, <a data-link="palmrealty.net">palmrealty.net</a> or <a data-link="solaranews.com">solaranews.com</a>.</p></div>`,
};

/* ---------------- Radio (Web Audio synth) ---------------- */
const STATIONS = [
  { name: 'Neon 101.5', desc: 'Synthwave after dark', f: 'N', c: '#ff3d7f', bpm: 108, wave: 'sawtooth', root: 220, scale: [0, 3, 7, 10, 12, 7, 3, 0] },
  { name: 'Gator FM', desc: 'Swamp-rock riffs', f: 'G', c: '#2d6b4f', bpm: 128, wave: 'square', root: 164.8, scale: [0, 0, 3, 5, 0, 7, 5, 3] },
  { name: 'Coastline Chill', desc: 'Slow beach tones', f: 'C', c: '#19d3c5', bpm: 76, wave: 'triangle', root: 261.6, scale: [0, 4, 7, 11, 14, 11, 7, 4] },
  { name: 'Bass Station 9', desc: 'Club bass, all night', f: '9', c: '#7b2ff7', bpm: 124, wave: 'sine', root: 55, scale: [0, 0, 12, 0, 7, 0, 10, 12] },
];
const radio = { on: -1, vol: .6 };
function radioPlay(i) {
  radioStop();
  const c = ac(), s = STATIONS[i]; c.resume();
  radio.on = i; radio.g = c.createGain(); radio.g.gain.value = radio.vol * .25; radio.g.connect(c.destination);
  let step = 0; const dur = 60 / s.bpm / 2;
  radio.t = setInterval(() => {
    const t = c.currentTime + .02, n = s.scale[step % s.scale.length];
    const o = c.createOscillator(), g = c.createGain();
    o.type = s.wave; o.frequency.value = s.root * 2 ** (n / 12);
    g.gain.setValueAtTime(.5, t); g.gain.exponentialRampToValueAtTime(.001, t + dur * .95);
    o.connect(g).connect(radio.g); o.start(t); o.stop(t + dur);
    if (step % 2 === 0) { // kick
      const k = c.createOscillator(), kg = c.createGain();
      k.frequency.setValueAtTime(140, t); k.frequency.exponentialRampToValueAtTime(40, t + .12);
      kg.gain.setValueAtTime(step % 4 === 0 ? .9 : .4, t); kg.gain.exponentialRampToValueAtTime(.001, t + .15);
      k.connect(kg).connect(radio.g); k.start(t); k.stop(t + .16);
    }
    step++;
  }, dur * 1000);
  notify('Now playing', s.name);
}
function radioStop() { clearInterval(radio.t); radio.g?.disconnect(); radio.on = -1; }

/* ---------------- Wallpaper / accent ---------------- */
const WALLS = {
  sunset: 'linear-gradient(#1a0838,#6b1b6e 45%,#ff5e6c 75%,#ffb347)',
  night: 'linear-gradient(#02010a,#0a1845 60%,#1b3a6b)',
  beach: 'linear-gradient(#3fc6ff,#9ae6ff 50%,#2ec4b6 60%,#f6d79b)',
  grid: 'linear-gradient(#120326,#3a0b52)',
};
function setWall(k) { document.body.className = document.body.className.replace(/wall-\w+/g, '').trim(); if (k !== 'sunset') document.body.classList.add('wall-' + k); S.wall = k; save(); }
function applyAccent() { document.documentElement.style.setProperty('--accent', S.accent); }

/* ---------------- Desktop icons ---------------- */
function renderIcons() {
  $('#icons').innerHTML = Object.entries(APPS).map(([id, a]) => `<button class="dicon" data-app="${id}">${glyph(id)}<span>${esc(a.name)}</span></button>`).join('');
}
$('#icons').addEventListener('dblclick', e => { const a = e.target.closest('[data-app]')?.dataset.app; if (a) openApp(a); });
$('#icons').addEventListener('keydown', e => { if (e.key === 'Enter') { const a = e.target.closest('[data-app]')?.dataset.app; if (a) openApp(a); } });
$('#icons').addEventListener('click', e => { if (matchMedia('(pointer:coarse)').matches) { const a = e.target.closest('[data-app]')?.dataset.app; if (a) openApp(a); } });

/* ---------------- Game clock ---------------- */
let lastHeatDrop = 0;
setInterval(() => {
  if ($('#desktop').classList.contains('hidden')) return;
  S.min += 1;
  if (S.min >= 24 * 60) {
    S.min -= 24 * 60; S.day++;
    const inc = S.props.reduce((t, id) => t + PROPS.find(p => p.id === id).income, 0);
    if (inc) { addCash(inc, 'Business income'); notify('Business income', '+' + money(inc), 'bank'); }
  }
  if (S.wanted && S.min - lastHeatDrop > 180) { lastHeatDrop = S.min; setWanted(S.wanted - 1); if (!S.wanted) notify('Heat is gone', 'The cops lost interest.', 'scanner'); }
  if (S.wanted === 0) lastHeatDrop = S.min;
  if (S.min % 240 === 0) newMailJob();
  STOCKS.forEach(s => { s.p = Math.max(1, s.p * (1 + rand(-.02, .021))); s.h.push(s.p); s.h.shift(); });
  if (S.min % 5 === 0) refreshApps('stocks');
  refreshTray(); save();
}, 1000);

/* ---------------- Boot & login ---------------- */
function runBoot() {
  $('#boot').classList.remove('hidden'); $('#login').classList.add('hidden');
  const lines = ['Loading kernel… ok', 'Mounting /safehouse… ok', 'Starting network (burner VPN)… ok', 'Checking for police backdoors… none found', 'Starting Sunbank sync… ok', 'Starting desktop…'];
  const log = $('#bootLog'); log.textContent = ''; let i = 0;
  const t = setInterval(() => {
    log.textContent += lines[i] + '\n'; $('#bootFill').style.width = ((i + 1) / lines.length * 100) + '%';
    if (++i >= lines.length) { clearInterval(t); setTimeout(() => { $('#boot').classList.add('hidden'); $('#login').classList.remove('hidden'); $('#pw').focus(); }, 400); }
  }, 280);
}
$('#loginForm').onsubmit = e => {
  e.preventDefault();
  $('#login').classList.add('hidden'); $('#desktop').classList.remove('hidden');
  refreshTray();
  if (!$('#desktop').dataset.greeted) { $('#desktop').dataset.greeted = 1; setTimeout(() => notify('Welcome back, Rico', `You have ${S.mail.filter(m => !m.read).length} unread messages.`, 'mail'), 600); }
};
addEventListener('keydown', e => {
  if (e.key === 'Escape') closeStart();
  if (e.key === 'Meta' || (e.ctrlKey && e.key === ' ')) $('#startBtn').click();
});

seedMail(); applyAccent(); setWall(S.wall); renderIcons(); refreshTray(); runBoot();
}
