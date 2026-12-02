// Tegnøving – flashcards med spaced repetition for tegn til tale (ASK).
// Tegn, bilder og videoer: Statped / Tegnbanken (minetegn.no). Video hentes direkte derfra.

const MEDIA = {
  video: 'https://www.minetegn.no/Tegnordbok-HTML/videos/',
  foto: 'https://www.minetegn.no/Tegnbanken-2016/data/tegn_foto/',
  hend: 'https://www.minetegn.no/Tegnbanken-2016/data/hendene/',
  bilde: 'https://www.minetegn.no/Tegnbanken-2016/data/foto/',
};
const STORE_KEY = 'tegnovning.v1';
const MIN = 60_000, DAY = 86_400_000;
const DAY_START_HOUR = 4;            // ny dag starter kl. 04, som i Anki
const LEARN_STEPS = [1, 10];          // minutter
const RELEARN_STEPS = [10];           // minutter
const LEARN_AHEAD = 20 * MIN;

// ---------- Data ----------
let DB = null;          // { groups, signs: [[word, video, foto, hend, bilde, [groups]]], basis }
let BY_WORD = new Map();

const sign = (w) => BY_WORD.get(w);
const S = (row) => ({ word: row[0], video: row[1], foto: row[2], hend: row[3], bilde: row[4], groups: row[5] });

// ---------- Lagring ----------
const defaults = () => ({ v: 1, cards: {}, log: {}, settings: { newPerDay: 10, mode: 'begge', speed: 1 }, seq: 0, lists: [] });
let store = load();
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && s.v === 1) return { ...defaults(), ...s, settings: { ...defaults().settings, ...s.settings } };
  } catch {}
  return defaults();
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
  catch { toast('Klarte ikke å lagre fremgang (lagring full?)'); }
}

// ---------- Tid ----------
const now = () => Date.now();
function dayStart(t = now()) {
  const d = new Date(t - DAY_START_HOUR * 3600_000);
  d.setHours(0, 0, 0, 0);
  return d.getTime() + DAY_START_HOUR * 3600_000;
}
function dayKey(t = now()) {
  const d = new Date(dayStart(t));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const todayLog = () => (store.log[dayKey()] ||= { n: 0, r: 0, ok: 0 });

// ---------- Kort ----------
// id = "p|ord" (produksjon: se ord, gjør tegnet) eller "g|ord" (gjenkjenning: se tegn, hva betyr det?)
const cardWord = (id) => id.slice(2);
const cardDir = (id) => id[0];

function dirsForMode() {
  const m = store.settings.mode;
  return m === 'prod' ? ['p'] : m === 'gjenk' ? ['g'] : ['p', 'g'];
}
function isAdded(word) { return !!(store.cards['p|' + word] || store.cards['g|' + word]); }

// first=true: legg tegnene først i køen av nye (brukes for egne lister)
function addWords(words, { first = false } = {}) {
  let added = 0;
  let minOrder = Math.min(0, ...Object.values(store.cards).map((c) => c.order));
  const prio = first ? (c, i) => { c.order = minOrder - words.length + i; } : null;
  for (const w of words) {
    const s = sign(w);
    if (!s) continue;
    for (const d of dirsForMode()) {
      const id = d + '|' + w;
      if (store.cards[id]) { if (prio && store.cards[id].s === 'new') prio(store.cards[id], words.indexOf(w)); continue; }
      // gjenkjenning krever noe å se på
      if (d === 'g' && !(s[1] || s[2] || s[3])) continue;
      store.cards[id] = { s: 'new', due: 0, ivl: 0, ease: 2.5, step: 0, reps: 0, lapses: 0, order: ++store.seq };
      if (prio) prio(store.cards[id], words.indexOf(w));
      added++;
    }
  }
  save();
  return added;
}
function removeWord(word) {
  delete store.cards['p|' + word];
  delete store.cards['g|' + word];
  save();
}

// ---------- Planlegging (SM-2 / Anki-lignende) ----------
function fuzz(ivl) {
  if (ivl < 3) return ivl;
  const f = Math.max(1, Math.round(ivl * 0.05));
  return ivl + Math.round((Math.random() * 2 - 1) * f);
}
const reviewDue = (ivl, t) => dayStart(t) + ivl * DAY;

// Returnerer nytt kort-objekt etter svar (1=Igjen, 2=Vanskelig, 3=Bra, 4=Lett)
function schedule(c, grade, t = now(), withFuzz = true) {
  const n = { ...c, reps: c.reps + 1 };
  const fz = withFuzz ? fuzz : (x) => x;
  const graduate = (ivl) => { n.s = 'review'; n.ivl = Math.min(3650, ivl); n.step = 0; n.due = reviewDue(n.ivl, t); };

  if (c.s === 'new' || c.s === 'learn') {
    n.s = 'learn';
    if (grade === 1) { n.step = 0; n.due = t + LEARN_STEPS[0] * MIN; }
    else if (grade === 2) {
      const m = c.step === 0 && LEARN_STEPS.length > 1 ? (LEARN_STEPS[0] + LEARN_STEPS[1]) / 2 : LEARN_STEPS[c.step];
      n.due = t + m * MIN;
    } else if (grade === 3) {
      n.step = c.step + 1;
      if (n.step >= LEARN_STEPS.length) graduate(1);
      else n.due = t + LEARN_STEPS[n.step] * MIN;
    } else graduate(4);
  } else if (c.s === 'review') {
    if (grade === 1) {
      n.lapses = c.lapses + 1;
      n.ease = Math.max(1.3, c.ease - 0.2);
      n.ivl = Math.max(1, Math.round(c.ivl * 0.5));
      n.s = 'relearn'; n.step = 0; n.due = t + RELEARN_STEPS[0] * MIN;
    } else if (grade === 2) {
      n.ease = Math.max(1.3, c.ease - 0.15);
      graduate(fz(Math.max(c.ivl + 1, Math.round(c.ivl * 1.2))));
    } else if (grade === 3) {
      graduate(fz(Math.max(c.ivl + 1, Math.round(c.ivl * c.ease))));
    } else {
      n.ease = c.ease + 0.15;
      graduate(fz(Math.max(c.ivl + 2, Math.round(c.ivl * c.ease * 1.3))));
    }
  } else { // relearn
    if (grade === 1 || grade === 2) { n.step = 0; n.due = t + RELEARN_STEPS[0] * MIN; }
    else if (grade === 3) graduate(c.ivl);
    else graduate(c.ivl + 1);
  }
  return n;
}

function fmtIvl(c, nextC, t = now()) {
  if (nextC.s === 'review') {
    const d = Math.round((nextC.due - dayStart(t)) / DAY);
    if (d < 31) return d + ' d';
    if (d < 365) return (d / 30.4).toFixed(d < 300 ? 0 : 1).replace('.', ',') + ' mnd';
    return (d / 365).toFixed(1).replace('.', ',') + ' år';
  }
  const m = Math.round((nextC.due - t) / MIN);
  return m < 60 ? `${m} min` : `${Math.round(m / 60)} t`;
}

// ---------- Kø ----------
function counts(t = now()) {
  const end = dayStart(t) + DAY;
  let learn = 0, due = 0, newAvail = 0, total = 0, mature = 0, young = 0, learning = 0;
  const introducedToday = introducedTodaySet();
  for (const [id, c] of Object.entries(store.cards)) {
    total++;
    if (c.s === 'new') { if (siblingOk(id, introducedToday)) newAvail++; continue; }
    if (c.s === 'learn' || c.s === 'relearn') { learning++; if (c.due <= t + LEARN_AHEAD) learn++; continue; }
    if (c.ivl >= 21) mature++; else young++;
    if (c.due < end) due++;
  }
  const newLeft = Math.max(0, store.settings.newPerDay - todayLog().n);
  return { learn, due, new: Math.min(newLeft, newAvail), newAvail, total, mature, young, learning };
}
function introducedTodaySet() {
  const set = new Set();
  const ds = dayStart();
  for (const [id, c] of Object.entries(store.cards)) if (c.intro && c.intro >= ds) set.add(cardWord(id));
  return set;
}
// Ikke vis begge retninger av samme tegn som nye samme dag
const siblingOk = (id, introducedToday) => !introducedToday.has(cardWord(id));

function nextCard(session) {
  const t = now();
  const end = dayStart(t) + DAY;
  let learnNow = null, learnSoon = null, review = null, fresh = null;
  const introducedToday = introducedTodaySet();
  for (const [id, c] of Object.entries(store.cards)) {
    if (id === session.lastId && Object.keys(store.cards).length > 1) continue;
    if (c.s === 'learn' || c.s === 'relearn') {
      if (c.due <= t) { if (!learnNow || c.due < store.cards[learnNow].due) learnNow = id; }
      else if (c.due <= t + LEARN_AHEAD) { if (!learnSoon || c.due < store.cards[learnSoon].due) learnSoon = id; }
    } else if (c.s === 'review' && c.due < end) {
      if (!review || c.due < store.cards[review].due || (c.due === store.cards[review].due && Math.random() < .3)) review = id;
    } else if (c.s === 'new' && siblingOk(id, introducedToday)) {
      if (!fresh || c.order < store.cards[fresh].order) fresh = id;
    }
  }
  const newLeft = store.settings.newPerDay - todayLog().n;
  if (newLeft <= 0) fresh = null;
  if (learnNow) return learnNow;
  if (review && fresh) return (session.done % 4 === 3) ? fresh : review;
  if (review) return review;
  if (fresh) return fresh;
  if (learnSoon) return learnSoon;
  // hvis eneste kort er det forrige
  if (session.lastId && store.cards[session.lastId]) {
    const c = store.cards[session.lastId];
    if ((c.s === 'learn' || c.s === 'relearn') && c.due <= t + LEARN_AHEAD) return session.lastId;
  }
  return null;
}

// ---------- Hjelpere ----------
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const url = (kind, file) => MEDIA[kind] + encodeURIComponent(file);
const view = () => $('#view');
function toast(msg) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = document.createElement('div');
  el.className = 'toast'; el.role = 'status'; el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Medievisning med faner for video / foto / tegning
function mediaBlock(s, { hideBilde = false } = {}) {
  const opts = [];
  if (s.video) opts.push(['video', 'Video']);
  if (s.foto) opts.push(['foto', 'Foto']);
  if (s.hend) opts.push(['hend', 'Tegning']);
  if (s.bilde && !hideBilde) opts.push(['bilde', 'Bilde']);
  const wrap = document.createElement('div');
  wrap.className = 'media';
  if (!opts.length) { wrap.innerHTML = '<div class="noimg">Ingen illustrasjon</div>'; return wrap; }
  const stage = document.createElement('div');
  const tabs = document.createElement('div');
  tabs.className = 'mediatabs';
  const show = (kind) => {
    stage.innerHTML = '';
    if (kind === 'video') {
      const v = document.createElement('video');
      Object.assign(v, { src: url('video', s.video), muted: true, autoplay: true, loop: true, playsInline: true, controls: false, preload: 'auto' });
      v.setAttribute('playsinline', '');
      v.setAttribute('aria-label', `Video av tegnet «${s.word}»`);
      v.addEventListener('loadedmetadata', () => { v.playbackRate = store.settings.speed; });
      v.addEventListener('click', () => (v.paused ? v.play() : v.pause()));
      v.addEventListener('error', () => { stage.innerHTML = `<div class="noimg">Fikk ikke lastet video${navigator.onLine ? '' : ' – du er frakoblet'}.</div>`; });
      stage.append(v);
    } else {
      const img = document.createElement('img');
      img.src = url(kind, s[kind]);
      img.alt = kind === 'bilde' ? s.word : `${kind === 'hend' ? 'Tegning' : 'Foto'} av tegnet «${s.word}»`;
      img.loading = 'lazy';
      img.addEventListener('error', () => { stage.innerHTML = '<div class="noimg">Fikk ikke lastet bilde.</div>'; });
      stage.append(img);
    }
    tabs.querySelectorAll('.chip[data-k]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === kind));
  };
  for (const [k, label] of opts) {
    const b = document.createElement('button');
    b.className = 'chip'; b.dataset.k = k; b.textContent = label; b.type = 'button';
    b.addEventListener('click', () => show(k));
    tabs.append(b);
  }
  if (s.video) {
    const sp = document.createElement('button');
    sp.className = 'chip'; sp.type = 'button';
    const label = () => (sp.textContent = `Fart ${String(store.settings.speed).replace('.', ',')}×`);
    label();
    sp.addEventListener('click', () => {
      const speeds = [1, 0.75, 0.5];
      store.settings.speed = speeds[(speeds.indexOf(store.settings.speed) + 1) % speeds.length];
      save(); label();
      const v = $('video', stage); if (v) v.playbackRate = store.settings.speed;
    });
    tabs.append(sp);
  }
  wrap.append(stage, tabs);
  show(opts[0][0]);
  return wrap;
}

function preload(id) {
  if (!id) return;
  const s = sign(cardWord(id));
  if (!s) return;
  if (s[1]) { const v = document.createElement('video'); v.preload = 'auto'; v.muted = true; v.src = url('video', s[1]); preload.keep = v; }
  if (s[2]) new Image().src = url('foto', s[2]);
}

// ---------- Visninger ----------
const routes = {
  ov: renderHome,
  okt: renderSession,
  laer: renderLearn,
  ordbok: renderDictionary,
  statistikk: renderStats,
  liste: renderImport,
  gjennomgang: renderDrill,
};

function route() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [name = 'ov', ...rest] = path.split('/');
  route.query = new URLSearchParams(query);
  const fn = routes[name] || renderHome;
  const tab = { okt: 'ov', liste: 'laer', gjennomgang: 'laer' }[name] || name;
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  if (a11yDialog && a11yDialog.open) a11yDialog.close();
  view().innerHTML = '';
  fn(rest.map(decodeURIComponent));
  window.scrollTo(0, 0);
}

function renderHome() {
  $('#title').textContent = 'Tegnøving';
  const c = counts();
  const log = todayLog();
  const total = c.learn + c.due + c.new;
  const v = view();
  v.innerHTML = `
    <div class="stack">
      <h2>${greeting()}</h2>
      <div class="card stack">
        <div class="counts">
          <div class="c-new"><b>${c.new}</b><span>Nye</span></div>
          <div class="c-learn"><b>${c.learn}</b><span>Lærer</span></div>
          <div class="c-due"><b>${c.due}</b><span>Repetisjon</span></div>
        </div>
        ${total
          ? '<a class="btn primary block" href="#/okt">Start øving</a>'
          : c.total
            ? `<p class="muted" style="text-align:center;margin:8px 0 0">Ferdig for nå! ${nextDueText()}</p>`
            : '<p class="muted" style="margin:4px 0 0">Du har ikke lagt til noen tegn ennå. Start med basisordforrådet – vanlige ord som brukes mye i tegn til tale.</p>'}
      </div>
      ${!c.total ? `<button class="btn primary block" id="startBasis">Legg til basisordforråd (${DB.basis.length} tegn)</button>` : ''}
      <div class="card">
        <dl class="kv">
          <dt>Øvd i dag</dt><dd>${plural(log.r, 'kort', 'kort')}</dd>
          <dt>Nye tegn i dag</dt><dd>${log.n} / ${store.settings.newPerDay}</dd>
          <dt>Dager på rad</dt><dd>${streak()}</dd>
          <dt>Tegn i læring</dt><dd>${new Set(Object.keys(store.cards).map(cardWord)).size}</dd>
        </dl>
      </div>
      ${c.total && !c.newAvail ? '<p class="small muted">Alle tegnene dine er påbegynt. <a href="#/laer">Legg til flere tegn</a> for å lære nye.</p>' : ''}
      <details class="card small">
        <summary><b>Slik fungerer det</b></summary>
        <p>Appen bruker <i>spaced repetition</i>: tegn du kan godt, ser du sjeldnere, mens tegn du strever med kommer oftere igjen.</p>
        <p><b>Ord → tegn:</b> Du ser et ord. Gjør tegnet selv (gjerne med hendene!), og trykk «Vis tegnet» for å sjekke.<br>
        <b>Tegn → ord:</b> Du ser tegnet. Hva betyr det?</p>
        <p>Vær ærlig når du vurderer deg selv: <b>Igjen</b> = kunne det ikke, <b>Vanskelig</b> = kom på det med nød og neppe, <b>Bra</b> = kunne det, <b>Lett</b> = helt uten å tenke.</p>
        <p>Litt hver dag gir best effekt. 10 nye tegn om dagen blir ~300 tegn i måneden.</p>
      </details>
      <footer class="credit">Tegn, foto og video: <a href="https://www.minetegn.no/Tegnbanken-2016/" target="_blank" rel="noopener">Statped – Tegnbanken</a>.</footer>
    </div>`;
  $('#startBasis')?.addEventListener('click', () => {
    const n = addWords(DB.basis.map((i) => DB.signs[i][0]));
    toast(`La til ${plural(n, 'kort', 'kort')}`);
    route();
  });
}
function greeting() {
  const h = new Date().getHours();
  return h < 10 ? 'God morgen' : h < 18 ? 'Hei' : 'God kveld';
}
function nextDueText() {
  let min = Infinity;
  for (const c of Object.values(store.cards)) if (c.s !== 'new' && c.due < min) min = c.due;
  if (min === Infinity) return '';
  const d = Math.round((dayStart(min) - dayStart()) / DAY);
  if (d <= 0) { const m = Math.max(1, Math.round((min - now()) / MIN)); return `Neste kort om ${m} min.`; }
  return d === 1 ? 'Neste repetisjon i morgen.' : `Neste repetisjon om ${d} dager.`;
}
function streak() {
  let n = 0, t = now();
  if (!(store.log[dayKey(t)]?.r)) t -= DAY; // i dag teller ikke mot deg før du har øvd
  while (store.log[dayKey(t)]?.r) { n++; t -= DAY; }
  return n;
}

// Øvingsøkt
const session = { done: 0, lastId: null, undo: null };
function renderSession() {
  $('#title').textContent = 'Øving';
  const id = nextCard(session);
  const v = view();
  if (!id) {
    v.innerHTML = `<div class="done card"><div class="big" aria-hidden="true">🎉</div><h2>Bra jobba!</h2>
      <p class="muted">Du er ferdig med kortene for nå. ${nextDueText()}</p>
      ${session.undo ? '<button class="btn" id="undo">Angre siste</button> ' : ''}
      <a class="btn primary" href="#/ov">Til start</a></div>`;
    $('#undo')?.addEventListener('click', undo);
    session.done = 0;
    return;
  }
  const c = store.cards[id];
  const s = S(sign(cardWord(id)));
  const dir = cardDir(id);
  const cnt = counts();
  v.innerHTML = `
    <div class="review">
      <div class="progress">
        <span>${dir === 'p' ? 'Ord → tegn' : 'Tegn → ord'}${c.s === 'new' ? ' · nytt' : ''}</span>
        <span class="q"><span class="n" title="Nye">${cnt.new}</span><span class="l" title="Lærer">${cnt.learn}</span><span class="r" title="Repetisjon">${cnt.due}</span></span>
      </div>
      <div class="prompt" id="front"></div>
      <div id="back"></div>
      <div class="spacer"></div>
      <div class="reveal" id="revealWrap"><button class="btn primary block" id="reveal">${dir === 'p' ? 'Vis tegnet' : 'Vis svaret'}</button>
      ${session.undo ? '<p class="tip"><a href="#" id="undo">Angre forrige svar</a></p>' : ''}</div>
    </div>`;
  const front = $('#front');
  if (dir === 'p') {
    front.innerHTML = `<div class="label">Hvordan tegner du</div><div class="word">${esc(s.word)}</div>
      <p class="tip">Gjør tegnet selv før du ser fasiten.</p>`;
    if (s.bilde) { const img = document.createElement('img'); img.src = url('bilde', s.bilde); img.alt = ''; img.style.cssText = 'max-height:22vh;max-width:70%;border-radius:12px;margin-top:6px'; front.append(img); }
  } else {
    front.innerHTML = '<div class="label">Hva betyr tegnet?</div>';
    front.append(mediaBlock(s, { hideBilde: true }));
  }
  $('#undo')?.addEventListener('click', (e) => { e.preventDefault(); undo(); });

  const reveal = () => {
    if (!$('#reveal')) return;
    const back = $('#back');
    if (dir === 'p') {
      back.append(mediaBlock(s, { hideBilde: true }));
    } else {
      back.innerHTML = `<div class="prompt"><div class="word">${esc(s.word)}</div></div>`;
      if (s.bilde) { const img = document.createElement('img'); img.src = url('bilde', s.bilde); img.alt = ''; img.style.cssText = 'display:block;max-height:20vh;max-width:60%;margin:6px auto;border-radius:12px'; back.append(img); }
    }
    const t = now();
    const labels = ['Igjen', 'Vanskelig', 'Bra', 'Lett'];
    $('#revealWrap').outerHTML = `<div class="answers" role="group" aria-label="Hvor godt kunne du det?">
      ${labels.map((l, i) => `<button class="a${i + 1}" data-g="${i + 1}">${l}<small>${fmtIvl(c, schedule(c, i + 1, t, false), t)}</small></button>`).join('')}
    </div>`;
    document.querySelectorAll('.answers button').forEach((b) => b.addEventListener('click', () => answer(id, +b.dataset.g)));
  };
  $('#reveal').addEventListener('click', reveal);
  session.reveal = reveal;
  session.current = id;
  // forhåndslast neste sannsynlige kort
  setTimeout(() => preload(nextCard({ ...session, lastId: id })), 300);
}

function answer(id, grade) {
  const c = store.cards[id];
  const log = todayLog();
  session.undo = { id, card: { ...c }, log: { ...log } };
  const n = schedule(c, grade);
  if (c.s === 'new') { n.intro = now(); log.n++; }
  log.r++; if (grade > 1) log.ok++;
  store.cards[id] = n;
  session.done++;
  session.lastId = id;
  save();
  renderSession();
}
function undo() {
  const u = session.undo;
  if (!u) return;
  store.cards[u.id] = u.card;
  store.log[dayKey()] = u.log;
  session.undo = null; session.lastId = null; session.done = Math.max(0, session.done - 1);
  save();
  if (location.hash !== '#/okt') location.hash = '#/okt'; else renderSession();
  toast('Angret');
}

// Legg til tegn
function groupStats() {
  const stats = DB.groups.map((name, i) => ({ name, i, words: [] }));
  for (const row of DB.signs) for (const g of row[5]) stats[g].words.push(row[0]);
  return stats.filter((g) => g.words.length).sort((a, b) => a.name.localeCompare(b.name, 'nb'));
}
function renderLearn() {
  $('#title').textContent = 'Legg til tegn';
  const v = view();
  const basisWords = DB.basis.map((i) => DB.signs[i][0]);
  const groups = groupStats();
  const row = (key, name, words, sub) => {
    const n = words.filter(isAdded).length;
    const pct = Math.round((n / words.length) * 100);
    return `<li><button class="row" data-key="${esc(key)}"><div class="grow"><div class="title">${esc(name)}</div>
      <div class="sub">${sub ? sub + ' · ' : ''}${n} av ${words.length} lagt til</div><div class="bar"><i style="width:${pct}%"></i></div></div>
      <span class="badge ${n === words.length ? 'on' : ''}">${n === words.length ? 'Alle' : 'Legg til'}</span></button></li>`;
  };
  v.innerHTML = `
    <p class="muted small">Velg hva du vil lære. Tegnene legges i køen og introduseres med ${store.settings.newPerDay} nye om dagen (kan endres under Fremgang).</p>
    <h3>Mine lister</h3>
    ${store.lists.length ? `<ul class="list card" style="padding:0 12px">${store.lists.map((l) => row('L' + l.id, l.name, l.words, 'Egen liste')).join('')}</ul>` : '<p class="small muted">Lag en liste med tegn du vil øve på, for eksempel «Månedens tegn» fra barnehagen.</p>'}
    <button class="btn block" id="newList" style="margin-top:8px">+ Ny liste</button>
    <h3>Anbefalt start</h3>
    <ul class="list card" style="padding:0 12px">${row('__basis', 'Basisordforråd for ASK', basisWords, 'Kjerneord for hverdagen')}</ul>
    <h3>Kategorier fra Tegnbanken</h3>
    <ul class="list card" style="padding:0 12px">${groups.map((g) => row(String(g.i), g.name, g.words)).join('')}</ul>
    <p class="small muted">Du kan også legge til enkelttegn fra <a href="#/ordbok">Ordboka</a>.</p>`;
  v.querySelectorAll('.row').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.key;
    if (k[0] === 'L') openList(k.slice(1));
    else if (k === '__basis') openDeck('Basisordforråd for ASK', basisWords, 'Vanlige kjerneord som brukes mye i tegn til tale: ja, nei, mer, ferdig, spise, drikke, mamma, pappa, følelser, farger, tall, ukedager m.m.');
    else { const g = groups.find((x) => String(x.i) === k); openDeck(g.name, g.words); }
  }));
  $('#newList').addEventListener('click', () => editList());
}

let a11yDialog = null;
function dialog(html) {
  if (!a11yDialog) {
    a11yDialog = document.createElement('dialog');
    document.body.append(a11yDialog);
    a11yDialog.addEventListener('click', (e) => { if (e.target === a11yDialog) a11yDialog.close(); });
    a11yDialog.addEventListener('close', () => { a11yDialog.innerHTML = ''; a11yDialog.onclosed?.(); a11yDialog.onclosed = null; });
  }
  a11yDialog.innerHTML = `<div class="dlg">${html}</div>`;
  a11yDialog.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => a11yDialog.close()));
  if (!a11yDialog.open) a11yDialog.showModal();
  return a11yDialog;
}

function openDeck(name, words, desc = '') {
  const withVideo = words.filter((w) => sign(w)[1]);
  const notAdded = words.filter((w) => !isAdded(w));
  const notAddedVideo = notAdded.filter((w) => sign(w)[1]);
  const d = dialog(`
    <header><h2>${esc(name)}</h2><button class="x" data-close aria-label="Lukk">×</button></header>
    ${desc ? `<p class="muted">${esc(desc)}</p>` : ''}
    <p>${words.length} tegn, ${withVideo.length} med video. ${notAdded.length ? `${notAdded.length} er ikke lagt til ennå.` : 'Alle er lagt til.'}</p>
    <div class="stack">
      ${notAddedVideo.length ? `<button class="btn primary block" data-add="video">Legg til ${notAddedVideo.length} tegn med video</button>` : ''}
      ${notAdded.length > notAddedVideo.length ? `<button class="btn block" data-add="all">Legg til alle ${notAdded.length} (også de uten video)</button>` : ''}
      ${notAdded.length > 20 ? '<button class="btn block" data-add="20">Legg til 20 første</button>' : ''}
    </div>
    <h3>Tegn</h3>
    <p class="small">${words.slice(0, 400).map((w) => `<a href="#" data-w="${esc(w)}" style="${isAdded(w) ? 'font-weight:600' : 'color:var(--muted)'}">${esc(w)}</a>`).join(', ')}${words.length > 400 ? ' …' : ''}</p>
    <p class="small muted">Uthevede tegn er allerede lagt til.</p>`);
  d.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.add;
    const list = k === 'video' ? notAddedVideo : k === 'all' ? notAdded : (notAddedVideo.length >= 20 ? notAddedVideo : notAdded).slice(0, 20);
    const n = addWords(list);
    d.close();
    toast(`La til ${list.length} tegn (${plural(n, 'kort', 'kort')})`);
    route();
  }));
  d.querySelectorAll('[data-w]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openSign(a.dataset.w, () => openDeck(name, words, desc)); }));
}

// ---------- Egne lister ----------
const listById = (id) => store.lists.find((l) => l.id === id);
const listLink = (l) => `${location.origin}${location.pathname}#/liste?n=${encodeURIComponent(l.name)}&t=${l.words.map(encodeURIComponent).join('|')}`;

function openList(id) {
  const l = listById(id);
  if (!l) return;
  const words = l.words.filter(sign);
  const notAdded = words.filter((w) => !isAdded(w));
  const d = dialog(`
    <header><h2>${esc(l.name)}</h2><button class="x" data-close aria-label="Lukk">×</button></header>
    <p>${plural(words.length, 'tegn', 'tegn')}. ${notAdded.length ? `${notAdded.length} er ikke lagt til i repetisjonen ennå.` : 'Alle er lagt til i repetisjonen.'}</p>
    <div class="stack">
      <a class="btn primary block" href="#/gjennomgang/${l.id}">Øv på lista nå</a>
      ${notAdded.length ? `<button class="btn block" id="addL">Legg til i daglig repetisjon (først i køen)</button>` : ''}
    </div>
    <p class="small muted">«Øv på lista nå» er fri øving som ikke påvirker repetisjonsplanen. Legg tegnene til i daglig repetisjon for å huske dem på lang sikt.</p>
    <h3>Tegn</h3>
    <ul class="list" id="lw">${words.map((w) => `<li><button class="row" data-w="${esc(w)}"><span class="grow title">${esc(w)}</span>${isAdded(w) ? '<span class="badge on">I læring</span>' : ''}</button></li>`).join('')}</ul>
    <div class="stack" style="margin-top:12px">
      <button class="btn block" id="share">Del lista (kopier lenke)</button>
      <button class="btn block" id="editL">Rediger lista</button>
      <button class="btn block" id="delL" style="color:var(--again)">Slett lista</button>
    </div>`);
  $('a[href^="#/gjennomgang"]', d).addEventListener('click', () => { drill.id = null; });
  $('#addL', d)?.addEventListener('click', () => {
    const n = addWords(words, { first: true });
    toast(`La til ${plural(n, 'kort', 'kort')} først i køen`);
    openList(id); if (location.hash.startsWith('#/laer')) renderLearnSoft();
  });
  d.querySelectorAll('[data-w]').forEach((b) => b.addEventListener('click', () => openSign(b.dataset.w, () => openList(id))));
  $('#share', d).addEventListener('click', async () => {
    const link = listLink(l);
    try {
      if (navigator.share) await navigator.share({ title: l.name, text: `Øv på «${l.name}» i Tegnøving`, url: link });
      else { await navigator.clipboard.writeText(link); toast('Lenke kopiert'); }
    } catch { /* avbrutt */ }
  });
  $('#editL', d).addEventListener('click', () => editList(l));
  $('#delL', d).addEventListener('click', () => {
    if (!confirm(`Slette lista «${l.name}»? Tegnene blir værende i repetisjonen.`)) return;
    store.lists = store.lists.filter((x) => x.id !== id); save(); d.close(); route();
  });
}
function renderLearnSoft() { const y = window.scrollY; view().innerHTML = ''; renderLearn(); window.scrollTo(0, y); }

// Finn mulige tegn for et ord fra brukeren
const baseOf = (w) => w.toLowerCase().replace(/\s+\(\d+\)$/, '').replace(/\s+\d+$/, '').trim();
function candidates(q) {
  q = q.toLowerCase().trim();
  if (!q) return [];
  const exact = [], near = [], prefix = [];
  for (const r of DB.signs) {
    const w = r[0].toLowerCase(), b = baseOf(r[0]);
    const core = b.replace(/\s*\(.*?\)/g, '').split('/')[0].trim();
    if (w === q || b === q) exact.push(r);
    else if (core === q) near.push(r);
    else if (w.startsWith(q)) prefix.push(r);
  }
  const byVideo = (a, b) => (!!b[1] - !!a[1]);
  return [...exact.sort(byVideo), ...near.sort(byVideo), ...prefix.slice(0, 4)].slice(0, 8).map((r) => r[0]);
}

function editList(existing = null) {
  const picks = existing ? existing.words.map((w) => ({ q: w, opts: [w], sel: w })) : [];
  const d = dialog(`
    <header><h2>${existing ? 'Rediger liste' : 'Ny liste'}</h2><button class="x" data-close aria-label="Lukk">×</button></header>
    <div class="stack">
      <label class="small">Navn<input class="search" id="ln" value="${esc(existing?.name || '')}" placeholder="F.eks. Månedens tegn – desember"></label>
      <label class="small">Ord (skill med komma eller ny linje)<textarea class="search" id="lt" rows="3" style="padding:10px 14px" placeholder="hei, ha det, glad, lei seg"></textarea></label>
      <button class="btn block" id="find">Finn tegn</button>
      <div id="picks"></div>
      <button class="btn primary block" id="saveL">Lagre lista</button>
    </div>`);
  const drawPicks = () => {
    $('#picks', d).innerHTML = picks.map((p, i) => `
      <div class="card" style="padding:10px 12px;margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;align-items:center"><b>${esc(p.q)}</b>
          <button class="chip" data-rm="${i}" aria-label="Fjern ${esc(p.q)}">Fjern</button></div>
        ${p.opts.length ? `<div class="chips" style="flex-wrap:wrap">${p.opts.map((o) => `<button class="chip" data-i="${i}" data-o="${esc(o)}" aria-pressed="${o === p.sel}">${esc(o)}${sign(o)[1] ? '' : ' (uten video)'}</button>`).join('')}</div>
          <a href="#" class="small" data-prev="${i}">Se valgt tegn</a>` : '<p class="small muted" style="margin:6px 0 0">Fant ikke noe tegn. Prøv et annet ord eller søk i Ordboka.</p>'}
      </div>`).join('');
    d.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { picks[+b.dataset.i].sel = b.dataset.o; drawPicks(); }));
    d.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { picks.splice(+b.dataset.rm, 1); drawPicks(); }));
    d.querySelectorAll('[data-prev]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const p = picks[+a.dataset.prev];
      const box = a.nextElementSibling?.classList?.contains('media') ? a.nextElementSibling : null;
      if (box) { box.remove(); return; }
      a.after(mediaBlock(S(sign(p.sel))));
    }));
  };
  $('#find', d).addEventListener('click', () => {
    for (const q of $('#lt', d).value.split(/[,\n;]+/).map((x) => x.trim()).filter(Boolean)) {
      const opts = candidates(q);
      picks.push({ q, opts, sel: opts[0] || null });
    }
    $('#lt', d).value = '';
    drawPicks();
  });
  $('#saveL', d).addEventListener('click', () => {
    const name = $('#ln', d).value.trim() || 'Min liste';
    const words = [...new Set(picks.map((p) => p.sel).filter(Boolean))];
    if (!words.length) { toast('Legg til minst ett tegn'); return; }
    let l = existing ? listById(existing.id) : null;
    if (l) Object.assign(l, { name, words });
    else { l = { id: String(Date.now()), name, words }; store.lists.push(l); }
    save();
    if (location.hash.startsWith('#/laer')) renderLearnSoft();
    openList(l.id);
  });
  drawPicks();
}

// Import fra delt lenke: #/liste?n=Navn&t=ord1|ord2
function renderImport() {
  const q = route.query;
  const name = (q.get('n') || 'Delt liste').slice(0, 80);
  const words = (q.get('t') || '').split('|').filter((w) => sign(w));
  if (!words.length) { location.replace('#/laer'); return; }
  let l = store.lists.find((x) => x.name === name);
  if (l) l.words = words;
  else { l = { id: String(Date.now()), name, words }; store.lists.push(l); }
  save();
  history.replaceState(null, '', '#/laer');
  route();
  toast(`Lista «${name}» er lagt til`);
  openList(l.id);
}

// Fri øving på en liste (påvirker ikke repetisjonsplanen)
const drill = { id: null, queue: [], dir: 'p', round: 0, known: 0 };
function renderDrill([id]) {
  const l = listById(id);
  if (!l) { location.replace('#/laer'); return; }
  $('#title').textContent = l.name;
  if (drill.id !== id || !drill.queue.length && drill.restart) {
    Object.assign(drill, { id, queue: shuffle(l.words.filter(sign)), known: 0, restart: false });
  }
  const v = view();
  const total = l.words.filter(sign).length;
  if (!drill.queue.length) {
    v.innerHTML = `<div class="done card"><div class="big" aria-hidden="true">🙌</div><h2>Du kan alle ${total}!</h2>
      <p class="muted">Øv gjerne litt igjen i morgen. Legg tegnene i daglig repetisjon for å huske dem lenge.</p>
      <div class="stack"><button class="btn primary block" id="again">Øv en gang til</button>
      ${l.words.some((w) => !isAdded(w)) ? '<button class="btn block" id="addL">Legg til i daglig repetisjon</button>' : ''}
      <a class="btn block" href="#/laer">Tilbake</a></div></div>`;
    $('#again').addEventListener('click', () => { drill.restart = true; renderDrill([id]); });
    $('#addL')?.addEventListener('click', () => { const n = addWords(l.words, { first: true }); toast(`La til ${plural(n, 'kort', 'kort')}`); renderDrill([id]); });
    return;
  }
  const w = drill.queue[0];
  const s = S(sign(w));
  const p = drill.dir === 'p';
  v.innerHTML = `
    <div class="review">
      <div class="progress"><span>${drill.known} av ${total} kan du</span>
        <button class="chip" id="flip">${p ? 'Ord → tegn' : 'Tegn → ord'} ⇄</button></div>
      <div class="bar" style="margin-bottom:12px"><i style="width:${(drill.known / total) * 100}%"></i></div>
      <div class="prompt" id="front">${p ? `<div class="label">Hvordan tegner du</div><div class="word">${esc(s.word)}</div>` : '<div class="label">Hva betyr tegnet?</div>'}</div>
      <div id="back"></div>
      <div class="spacer"></div>
      <div class="reveal" id="revealWrap"><button class="btn primary block" id="reveal">${p ? 'Vis tegnet' : 'Vis svaret'}</button></div>
    </div>`;
  if (!p) $('#front').append(mediaBlock(s, { hideBilde: true }));
  $('#flip').addEventListener('click', () => { drill.dir = p ? 'g' : 'p'; renderDrill([id]); });
  const reveal = () => {
    if (!$('#reveal')) return;
    if (p) $('#back').append(mediaBlock(s, { hideBilde: true }));
    else $('#back').innerHTML = `<div class="prompt"><div class="word">${esc(s.word)}</div></div>`;
    $('#revealWrap').outerHTML = `<div class="answers" style="grid-template-columns:1fr 1fr">
      <button class="a1" id="miss">Øv mer<small>kommer igjen</small></button>
      <button class="a3" id="hit">Kunne det<small>${drill.queue.length - 1} igjen</small></button></div>`;
    $('#miss').addEventListener('click', () => { drill.queue.push(drill.queue.shift()); if (drill.queue.length > 2) { const x = drill.queue.pop(); drill.queue.splice(Math.min(3, drill.queue.length), 0, x); } renderDrill([id]); });
    $('#hit').addEventListener('click', () => { drill.queue.shift(); drill.known++; renderDrill([id]); });
  };
  $('#reveal').addEventListener('click', reveal);
  drill.reveal = reveal;
}
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function openSign(word, back) {
  const s = S(sign(word));
  const d = dialog(`
    <header><h2>${esc(s.word)}</h2><button class="x" data-close aria-label="Lukk">×</button></header>
    <div id="sm"></div>
    <p class="small muted">${s.groups.map((g) => esc(DB.groups[g])).join(' · ')}</p>
    <div class="stack">
      ${isAdded(word) ? `<button class="btn block" id="rm">Fjern fra læring</button>` : `<button class="btn primary block" id="add">Legg til i læring</button>`}
      ${back ? '<button class="btn block" id="back">Tilbake</button>' : ''}
    </div>`);
  $('#sm', d).append(mediaBlock(s));
  $('#add', d)?.addEventListener('click', () => { addWords([word]); toast(`«${word}» lagt til`); openSign(word, back); refreshList?.(); });
  $('#rm', d)?.addEventListener('click', () => { removeWord(word); toast(`«${word}» fjernet`); openSign(word, back); refreshList?.(); });
  $('#back', d)?.addEventListener('click', back);
}

// Ordbok
let refreshList = null;
const dictState = { q: '', g: -1, limit: 60 };
const norm = (s) => s.toLowerCase().normalize('NFC');
function renderDictionary() {
  $('#title').textContent = 'Ordbok';
  const v = view();
  const groups = groupStats();
  v.innerHTML = `
    <input class="search" type="search" id="q" placeholder="Søk blant ${DB.signs.length.toLocaleString('nb')} tegn" autocomplete="off" value="${esc(dictState.q)}" aria-label="Søk etter tegn">
    <div class="chips" id="gchips">
      <button class="chip" data-g="-1">Alle</button><button class="chip" data-g="-2">Mine tegn</button>
      ${groups.map((g) => `<button class="chip" data-g="${g.i}">${esc(g.name)}</button>`).join('')}
    </div>
    <p class="small muted" id="hits"></p>
    <ul class="list card" style="padding:0 12px" id="results"></ul>
    <div id="more"></div>`;
  const update = () => {
    const q = norm(dictState.q.trim());
    v.querySelectorAll('#gchips .chip').forEach((c) => c.setAttribute('aria-pressed', +c.dataset.g === dictState.g));
    let rows = DB.signs;
    if (dictState.g >= 0) rows = rows.filter((r) => r[5].includes(dictState.g));
    if (dictState.g === -2) rows = rows.filter((r) => isAdded(r[0]));
    if (q) {
      const starts = [], has = [];
      for (const r of rows) { const w = norm(r[0]); if (w.startsWith(q)) starts.push(r); else if (w.includes(q)) has.push(r); }
      rows = starts.concat(has);
    }
    $('#hits').textContent = `${rows.length.toLocaleString('nb')} treff`;
    $('#results').innerHTML = rows.slice(0, dictState.limit).map((r) => `
      <li><button class="row" data-w="${esc(r[0])}"><div class="grow"><div class="title">${esc(r[0])}</div>
      <div class="sub">${[r[1] && 'video', r[2] && 'foto', r[3] && 'tegning'].filter(Boolean).join(' · ')}</div></div>
      ${isAdded(r[0]) ? '<span class="badge on">I læring</span>' : ''}</button></li>`).join('') || '<li class="muted" style="padding:16px 4px">Ingen treff.</li>';
    $('#more').innerHTML = rows.length > dictState.limit ? '<button class="btn block" id="moreBtn" style="margin-top:12px">Vis flere</button>' : '';
    $('#moreBtn')?.addEventListener('click', () => { dictState.limit += 120; update(); });
    $('#results').querySelectorAll('.row').forEach((b) => b.addEventListener('click', () => openSign(b.dataset.w)));
  };
  refreshList = update;
  let t;
  $('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { dictState.q = e.target.value; dictState.limit = 60; update(); }, 120); });
  v.querySelectorAll('#gchips .chip').forEach((c) => c.addEventListener('click', () => { dictState.g = +c.dataset.g; dictState.limit = 60; update(); }));
  update();
  if (dictState.g >= 0) v.querySelector(`#gchips .chip[data-g="${dictState.g}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

// Fremgang og innstillinger
function renderStats() {
  $('#title').textContent = 'Fremgang';
  const c = counts();
  const v = view();
  const ds = dayStart();
  const fc = Array(7).fill(0);
  for (const card of Object.values(store.cards)) {
    if (card.s === 'new') continue;
    const d = card.s === 'review' ? Math.max(0, Math.round((dayStart(card.due) - ds) / DAY)) : 0;
    if (d < 7) fc[d]++;
  }
  const max = Math.max(1, ...fc);
  const days = ['I dag', 'I morgen'].concat([2, 3, 4, 5, 6].map((i) => new Date(ds + i * DAY).toLocaleDateString('nb', { weekday: 'short' })));
  const last30 = Object.entries(store.log).filter(([k]) => k >= dayKey(now() - 29 * DAY));
  const rev30 = last30.reduce((a, [, l]) => a + l.r, 0);
  const ok30 = last30.reduce((a, [, l]) => a + (l.ok ?? 0), 0);
  const words = new Set(Object.keys(store.cards).map(cardWord));
  const mode = store.settings.mode;
  v.innerHTML = `
    <div class="stack">
      <div class="card">
        <dl class="kv">
          <dt>Tegn i læring</dt><dd>${words.size}</dd>
          <dt>Kort totalt</dt><dd>${c.total}</dd>
          <dt>Ikke påbegynt</dt><dd>${c.total - c.mature - c.young - c.learning}</dd>
          <dt>Lærer nå</dt><dd>${c.learning}</dd>
          <dt>Unge (intervall &lt; 3 uker)</dt><dd>${c.young}</dd>
          <dt>Modne (intervall ≥ 3 uker)</dt><dd>${c.mature}</dd>
          <dt>Dager på rad</dt><dd>${streak()}</dd>
          <dt>Repetisjoner siste 30 dager</dt><dd>${rev30}</dd>
          <dt>Riktig siste 30 dager</dt><dd>${rev30 ? Math.round((ok30 / rev30) * 100) + ' %' : '–'}</dd>
        </dl>
      </div>
      <div class="card"><b>Repetisjoner neste 7 dager</b>
        <div class="forecast">${fc.map((n, i) => `<div><b>${n}</b><i style="height:${(n / max) * 80}%"></i>${days[i]}</div>`).join('')}</div>
      </div>
      <h3>Innstillinger</h3>
      <div class="card" style="padding:4px 16px">
        <label class="field"><span>Nye tegn per dag</span><input type="number" id="npd" min="0" max="100" value="${store.settings.newPerDay}"></label>
        <label class="field"><span>Korttyper for nye tegn</span>
          <select id="mode">
            <option value="begge" ${mode === 'begge' ? 'selected' : ''}>Begge retninger</option>
            <option value="prod" ${mode === 'prod' ? 'selected' : ''}>Ord → tegn</option>
            <option value="gjenk" ${mode === 'gjenk' ? 'selected' : ''}>Tegn → ord</option>
          </select></label>
        <div class="field"><span>Videohastighet</span>
          <select id="speed">${[1, 0.75, 0.5].map((s) => `<option value="${s}" ${store.settings.speed === s ? 'selected' : ''}>${String(s).replace('.', ',')}×</option>`).join('')}</select></div>
      </div>
      <h3>Sikkerhetskopi</h3>
      <div class="card stack">
        <p class="small muted" style="margin:0">Fremgangen lagres bare på denne enheten. Ta en sikkerhetskopi innimellom, eller for å flytte til en annen enhet.</p>
        <button class="btn block" id="exp">Eksporter fremgang</button>
        <label class="btn block">Importer fremgang<input type="file" id="imp" accept="application/json,.json" hidden></label>
        <button class="btn block" id="reset" style="color:var(--again)">Nullstill alt</button>
      </div>
      <footer class="credit">Tegn, foto og video tilhører <a href="https://www.minetegn.no/Tegnbanken-2016/" target="_blank" rel="noopener">Statped – Tegnbanken</a> og hentes direkte derfra. Video krever nett.</footer>
    </div>`;
  $('#npd').addEventListener('change', (e) => { store.settings.newPerDay = Math.max(0, Math.min(100, +e.target.value || 0)); save(); toast('Lagret'); });
  $('#mode').addEventListener('change', (e) => {
    store.settings.mode = e.target.value; save();
    if (e.target.value !== 'gjenk' && e.target.value !== 'prod') {
      // legg til manglende søsterkort for tegn som allerede er i læring
      const n = addWords([...words]);
      toast(n ? `Lagret – la til ${n} kort for den andre retningen` : 'Lagret');
    } else toast('Lagret – gjelder tegn du legger til fra nå');
  });
  $('#speed').addEventListener('change', (e) => { store.settings.speed = +e.target.value; save(); toast('Lagret'); });
  $('#exp').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tegnovning-${dayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('#imp').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.v !== 1 || typeof data.cards !== 'object') throw new Error();
      if (!confirm(`Erstatte fremgangen på denne enheten med filen (${Object.keys(data.cards).length} kort)?`)) return;
      store = { ...defaults(), ...data, settings: { ...defaults().settings, ...data.settings } };
      save(); toast('Importert'); route();
    } catch { toast('Ugyldig fil'); }
  });
  $('#reset').addEventListener('click', () => {
    if (!confirm('Slette all fremgang og alle tegn i læring? Dette kan ikke angres.')) return;
    store = defaults(); save(); toast('Nullstilt'); route();
  });
}

// ---------- Tastatur (nyttig på PC/nettbrett med tastatur) ----------
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea') || a11yDialog?.open) return;
  if (location.hash.startsWith('#/gjennomgang')) {
    if ((e.key === ' ' || e.key === 'Enter') && $('#reveal')) { e.preventDefault(); drill.reveal(); }
    else if (e.key === '1') $('#miss')?.click(); else if (e.key === '2') $('#hit')?.click();
    return;
  }
  if (!location.hash.startsWith('#/okt')) return;
  if ((e.key === ' ' || e.key === 'Enter') && $('#reveal')) { e.preventDefault(); session.reveal(); }
  else if (/^[1-4]$/.test(e.key) && $('.answers')) answer(session.current, +e.key);
  else if (e.key === 'u' && session.undo) undo();
});

// ---------- Oppstart ----------
function netStatus() { $('#netstatus').hidden = navigator.onLine; }
window.addEventListener('online', netStatus);
window.addEventListener('offline', netStatus);
window.addEventListener('hashchange', route);

async function init() {
  netStatus();
  try {
    const res = await fetch('data/signs.json');
    DB = await res.json();
  } catch {
    view().innerHTML = '<p class="loading">Klarte ikke å laste tegnene. Sjekk nettforbindelsen og prøv igjen.</p>';
    return;
  }
  BY_WORD = new Map(DB.signs.map((r) => [r[0], r]));
  // rydd bort kort for tegn som ikke finnes lenger
  for (const id of Object.keys(store.cards)) if (!BY_WORD.has(cardWord(id))) delete store.cards[id];
  route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
}
init();
