// Thunai presentation mode: fit-to-window device scaling, layout toggle,
// wallpaper cycling, side keys and a team badge. Plain ES module, no deps.
// All of it is inert below 960px: the widgets are created `hidden` and only
// revealed while the (min-width: 960px) media query matches, and the CSS
// that styles them lives entirely inside that same media query.

const LS_LAYOUT = 'thunai.layout'; // 'framed' | 'plain'
const LS_WALL = 'thunai.wall';     // 'plain' | 'grid' | 'doodle'
const WALLS = ['plain', 'grid', 'doodle'];
const WALL_NAMES = { plain: 'Plain gradient', grid: 'Grid', doodle: 'Rupee doodles' };
const TEAM = { name: 'Merge Conflict', members: ['Bhoopesh', 'Mirudhula'] };

// Phone visual box = 784 tall (760 viewport + 24) + 2 * 14px margin = 812.
// Width = 390 + bezel highlight + side keys, about 440.
const FIT_W = 440;
const FIT_H = 812;

const NS = 'http://www.w3.org/2000/svg';

function lsGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* private window */ }
}

function el(tag, className, attrs) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) for (const k in attrs) node.setAttribute(k, attrs[k]);
  return node;
}

function icon(markup) {
  const wrap = document.createElement('div');
  wrap.innerHTML = '<svg xmlns="' + NS + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + markup + '</svg>';
  return wrap.firstChild;
}

const ICON_FRAMED = '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M10.5 5h3M10.5 19h3"/>';
const ICON_PLAIN = '<rect x="4" y="3" width="16" height="18" rx="1.5" stroke-dasharray="3 2.5"/>';
const ICON_WALL = '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>';

// Thunai palette: blue app disc, orange ring (matches the favicon).
const MASCOT = '<svg xmlns="' + NS + '" viewBox="0 0 40 40" aria-hidden="true" focusable="false">' +
  '<ellipse cx="20" cy="37" rx="9" ry="1.8" fill="#000" opacity=".25"/>' +
  '<circle cx="20" cy="21" r="14" fill="#1d4ed8"/>' +
  '<circle cx="20" cy="21" r="14" fill="none" stroke="#3b82f6" stroke-width="2"/>' +
  '<circle cx="20" cy="21" r="8" fill="none" stroke="#f97316" stroke-width="2.5" opacity=".9"/>' +
  '<g class="tb-eyes">' +
  '<circle cx="15.5" cy="19" r="2.3" fill="#fff"/><circle cx="24.5" cy="19" r="2.3" fill="#fff"/>' +
  '<circle cx="16" cy="19.4" r="1.1" fill="#0b1020"/><circle cx="25" cy="19.4" r="1.1" fill="#0b1020"/>' +
  '</g>' +
  '<path d="M16 25q4 3.2 8 0" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>' +
  '<g class="tb-arm"><path d="M33 22q4-1 4.5-6" fill="none" stroke="#f97316" stroke-width="3" stroke-linecap="round"/></g>' +
  '</svg>';

// Fit to the room the phone actually has: the viewport minus the compact
// header, footer strip and the stage's vertical padding. Never scales above 1.
function fitDevice() {
  const head = document.querySelector('.judge-head');
  const stage = document.querySelector('.stage');
  const foot = document.querySelector('.judge-foot');
  let used = (head ? head.offsetHeight : 0) + (foot ? foot.offsetHeight : 0);
  if (stage) {
    const cs = getComputedStyle(stage);
    used += (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  }
  const w = innerWidth - 48;
  const h = innerHeight - used - 8;
  const fit = Math.max(0.3, Math.min(1, w / FIT_W, h / FIT_H));
  document.documentElement.style.setProperty('--fit-phone', String(fit));
}

let started = false;

export function initPresentation() {
  if (started) return;
  started = true;
  try {
    const root = document.documentElement;
    const body = document.body;
    if (!root || !body) return;

    // ---- restore persisted choices ----
    let layout = lsGet(LS_LAYOUT) === 'plain' ? 'plain' : 'framed';
    const savedWall = lsGet(LS_WALL);
    let wall = WALLS.indexOf(savedWall) >= 0 ? savedWall : 'plain';

    // ---- side keys ----
    const keys = el('div', 'device-keys', { 'aria-hidden': 'true' });
    for (let i = 0; i < 4; i++) keys.appendChild(document.createElement('i'));
    keys.hidden = true;

    // ---- layout toggle ----
    const toggle = el('div', 'layout-toggle', { role: 'group', 'aria-label': 'Presentation view' });
    const btnFramed = el('button', 'lt-btn lt-framed', { type: 'button', 'aria-label': 'Framed view', title: 'Framed view' });
    btnFramed.appendChild(icon(ICON_FRAMED));
    const btnPlain = el('button', 'lt-btn lt-plain', { type: 'button', 'aria-label': 'Plain view', title: 'Plain view' });
    btnPlain.appendChild(icon(ICON_PLAIN));
    const sep = el('span', 'layout-sep', { role: 'separator', 'aria-orientation': 'vertical' });
    const btnWall = el('button', 'lt-btn lt-wall', { type: 'button' });
    btnWall.appendChild(icon(ICON_WALL));
    toggle.append(btnFramed, btnPlain, sep, btnWall);
    toggle.hidden = true;

    // ---- team badge ----
    const members = TEAM.members.join(' and ');
    const badge = el('button', 'team-badge', {
      type: 'button',
      'aria-expanded': 'false',
      'aria-label': 'Team ' + TEAM.name + ': ' + members + '. Press to show or hide the team members.'
    });
    const mascot = el('span', 'tb-mascot', { 'aria-hidden': 'true' });
    mascot.innerHTML = MASCOT;
    const text = el('span', 'tb-text');
    const nameEl = el('b', 'tb-name');
    nameEl.textContent = TEAM.name;
    const list = el('span', 'tb-members');
    TEAM.members.forEach(function (m) {
      const chip = el('span', 'tb-member');
      chip.textContent = m;
      list.appendChild(chip);
    });
    text.append(nameEl, list);
    badge.append(mascot, text);
    badge.hidden = true;

    body.append(keys, toggle, badge);

    // ---- keys follow the phone's on-screen box (page coordinates) ----
    let keysQueued = false;
    function placeKeys() {
      keysQueued = false;
      const phone = document.getElementById('phone');
      if (!phone || keys.hidden) return;
      const r = phone.getBoundingClientRect();
      keys.style.left = (r.left + window.scrollX) + 'px';
      keys.style.top = (r.top + window.scrollY) + 'px';
      keys.style.width = r.width + 'px';
      keys.style.height = r.height + 'px';
    }
    function queueKeys() {
      if (keysQueued) return;
      keysQueued = true;
      requestAnimationFrame(placeKeys);
    }

    // ---- state -> DOM ----
    function applyLayout() {
      if (layout === 'plain') root.dataset.layout = 'plain';
      else delete root.dataset.layout;
      btnFramed.setAttribute('aria-pressed', String(layout === 'framed'));
      btnPlain.setAttribute('aria-pressed', String(layout === 'plain'));
      fitDevice();
      queueKeys();
    }
    function applyWall() {
      if (wall === 'plain') delete root.dataset.wall;
      else root.dataset.wall = wall;
      const next = WALLS[(WALLS.indexOf(wall) + 1) % WALLS.length];
      const label = 'Wallpaper: ' + WALL_NAMES[wall] + '. Switch to ' + WALL_NAMES[next] + '.';
      btnWall.setAttribute('aria-label', label);
      btnWall.title = label;
    }
    applyLayout();
    applyWall();

    btnFramed.addEventListener('click', function () { layout = 'framed'; lsSet(LS_LAYOUT, layout); applyLayout(); });
    btnPlain.addEventListener('click', function () { layout = 'plain'; lsSet(LS_LAYOUT, layout); applyLayout(); });
    btnWall.addEventListener('click', function () {
      wall = WALLS[(WALLS.indexOf(wall) + 1) % WALLS.length];
      lsSet(LS_WALL, wall);
      applyWall();
    });

    // ---- badge: open on hover / focus / click (click pins it) ----
    let pinned = false;
    let hover = false;
    function focused() {
      try { return badge.matches(':focus-visible'); } catch (e) { return false; }
    }
    function syncBadge() {
      badge.classList.toggle('is-open', pinned);
      badge.setAttribute('aria-expanded', String(pinned || hover || focused()));
    }
    badge.addEventListener('mouseenter', function () { hover = true; syncBadge(); });
    badge.addEventListener('mouseleave', function () { hover = false; syncBadge(); });
    badge.addEventListener('focus', syncBadge);
    badge.addEventListener('blur', syncBadge);
    badge.addEventListener('click', function () { pinned = !pinned; syncBadge(); });
    document.addEventListener('click', function (e) {
      if (pinned && !badge.contains(e.target)) { pinned = false; syncBadge(); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && pinned) { pinned = false; syncBadge(); }
    });

    // ---- show widgets and scale only at >=960px ----
    const mq = window.matchMedia('(min-width: 960px)');
    function onMedia() {
      const on = mq.matches;
      keys.hidden = !on;
      toggle.hidden = !on;
      badge.hidden = !on;
      if (on) { fitDevice(); queueKeys(); }
    }
    if (mq.addEventListener) mq.addEventListener('change', onMedia);
    else if (mq.addListener) mq.addListener(onMedia);
    onMedia();

    window.addEventListener('resize', function () { fitDevice(); queueKeys(); });
    window.addEventListener('load', queueKeys);
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(function () { fitDevice(); queueKeys(); });
      ro.observe(body);
      const phone = document.getElementById('phone');
      if (phone) ro.observe(phone);
      const head = document.querySelector('.judge-head');
      if (head) ro.observe(head);
      const foot = document.querySelector('.judge-foot');
      if (foot) ro.observe(foot);
    }
    // Header and footer reveal their text on hover/focus, so they must be focusable.
    ['.judge-head', '.judge-foot'].forEach(function (sel) {
      const n = document.querySelector(sel);
      if (n && !n.hasAttribute('tabindex')) n.setAttribute('tabindex', '0');
    });
    fitDevice();
  } catch (err) {
    // Presentation chrome is optional; never break the app.
    if (typeof console !== 'undefined') console.warn('Thunai presentation mode failed:', err);
  }
}
