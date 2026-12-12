import { createGame, flip, hideOpen, isWon, inProgress, lockedKind } from './game.js';
import { AudioBank } from './audio.js';

const LEVEL_KEY = 'otiyot.level';
const INTRO_KEY = 'otiyot.introSeen';
const LEVELS = [4, 6, 8, 10];
const HOLD_MS = 800;        // long press that opens the parent settings
const MIN_MISS_MS = 1400;   // shortest time a wrong pair stays open
const AFTER_SOUND_MS = 900; // extra time after the last sound before closing

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const zones = { letter: $('zone-letter'), sound: $('zone-sound') };

const SPEAKER_SVG = `<svg class="speaker" viewBox="0 0 24 24" aria-hidden="true">
  <path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/>
  <path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
    d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>
</svg>`;
const EAR_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/>
  <path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M16 8.5a5 5 0 0 1 0 7"/>
</svg>`;
const TILE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path fill="currentColor" d="M2.5 5.5C5.6 4.4 8.8 4.6 11.3 6.4v13c-2.5-1.6-5.7-1.8-8.8-.8zM21.5 5.5c-3.1-1.1-6.3-.9-8.8.9v13c2.5-1.6 5.7-1.8 8.8-.8z"/>
</svg>`;
const STAR_SVG = `<svg class="star" viewBox="0 0 24 24" aria-hidden="true">
  <path fill="currentColor" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/>
</svg>`;

let letters = [];
let byId = new Map();
let game = null;
let level = 6;
let hideTimer = null;
const audio = new AudioBank();

// ---------- start ----------

async function init() {
  const res = await fetch('data/letters.json');
  letters = (await res.json()).letters;
  byId = new Map(letters.map((l) => [l.id, l]));

  const saved = Number(storage.get(LEVEL_KEY));
  if (LEVELS.includes(saved)) level = saved;

  const failed = await audio.load(letters);
  $('loading').classList.remove('show');
  if (failed) console.warn(`${failed} audio clip(s) missing`);

  bindUi();
  newGame();
  if (!storage.get(INTRO_KEY)) showIntro();

  if ('serviceWorker' in navigator) {
    // When a new version takes over a page that an older one was serving,
    // reload once so the new files are used straight away.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update())
      .catch((e) => console.warn('SW:', e));
  }
}

const storage = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* private mode */ } },
};

function bindUi() {
  window.addEventListener('resize', layout);
  bindParentButton();

  $('intro-go').addEventListener('click', () => {
    audio.unlock();
    storage.set(INTRO_KEY, '1');
    $('intro').classList.remove('show');
  });

  document.querySelectorAll('input[name="level"]').forEach((r) => {
    r.addEventListener('change', () => {
      level = Number(r.value);
      storage.set(LEVEL_KEY, String(level));
      updateSettingsNote();
    });
  });
  $('restart').addEventListener('click', onRestart);
  $('settings-close').addEventListener('click', closeSettings);
  $('show-intro').addEventListener('click', () => { closeSettings(); showIntro(); });
  $('again').addEventListener('click', () => {
    audio.unlock();
    $('win').classList.remove('show');
    newGame();
  });
}

function showIntro() {
  $('intro').classList.add('show');
}

// ---------- board ----------

function newGame() {
  clearTimeout(hideTimer);
  game = createGame(letters, level);
  zones.letter.innerHTML = '';
  zones.sound.innerHTML = '';
  game.cards.forEach((card) => zones[card.kind].appendChild(renderCard(card)));
  renderStars();
  updateTurn();
  layout();
}

function renderCard(card) {
  const l = byId.get(card.id);
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `card ${card.kind}`;
  el.dataset.index = card.index;
  el.setAttribute('aria-label', card.kind === 'letter' ? 'קלף אות סגור' : 'קלף צליל סגור');
  const face = card.kind === 'letter'
    ? `<span class="letter-char">${l.char}</span>`
    : `${SPEAKER_SVG}<span class="caption">${l.name}</span>`;
  el.innerHTML = `<span class="inner">
      <span class="side back" aria-hidden="true"><span class="mark">${card.kind === 'letter' ? TILE_SVG : EAR_SVG}</span></span>
      <span class="side front">${face}</span>
    </span>`;
  el.addEventListener('click', () => onTap(card.index));
  return el;
}

const cardEl = (index) => boardEl.querySelector(`.card[data-index="${index}"]`);

function setUp(index, up) {
  const card = game.cards[index];
  const el = cardEl(index);
  el.classList.toggle('up', up);
  const l = byId.get(card.id);
  el.setAttribute('aria-label', !up
    ? (card.kind === 'letter' ? 'קלף אות סגור' : 'קלף צליל סגור')
    : (card.kind === 'letter' ? `האות ${l.char}` : 'צליל'));
}

function renderStars() {
  const el = $('stars');
  el.innerHTML = Array.from({ length: game.total }, () => STAR_SVG).join('');
  el.setAttribute('aria-label', `נמצאו ${game.pairs} מתוך ${game.total} זוגות`);
}

function lightStar() {
  const stars = $('stars').querySelectorAll('.star');
  if (stars[game.pairs - 1]) stars[game.pairs - 1].classList.add('on');
  $('stars').setAttribute('aria-label', `נמצאו ${game.pairs} מתוך ${game.total} זוגות`);
}

// ---------- play ----------

function playName(card) {
  const el = cardEl(card.index);
  audio.play(card.id, {
    onStart: () => el.classList.add('playing'),
    onEnd: () => el.classList.remove('playing'),
  });
}

function onTap(index) {
  audio.unlock();
  const card = game.cards[index];

  // A sound card that is already face up (open or found) plays its name again.
  if ((card.up || card.matched) && card.kind === 'sound') {
    playName(card);
    return;
  }

  const result = flip(game, index);
  if (result === 'ignored') return;
  if (result === 'locked') {
    nudge(card.kind === 'letter' ? 'sound' : 'letter');
    return;
  }

  setUp(index, true);
  updateTurn();
  if (card.kind === 'sound') playName(card);

  if (result === 'match') onMatch(card);
  else if (result === 'miss') onMiss();
}

// After one card is open, its side is dimmed and the other side glows, so it
// is clear where the next tap goes.
function updateTurn() {
  const locked = lockedKind(game);
  for (const kind of ['letter', 'sound']) {
    const zone = zones[kind].closest('.zone');
    zone.classList.toggle('locked', locked === kind);
    zone.classList.toggle('turn', !!locked && locked !== kind);
    zones[kind].querySelectorAll('.card').forEach((el) => {
      if (locked === kind) el.setAttribute('aria-disabled', 'true');
      else el.removeAttribute('aria-disabled');
    });
  }
}

// A tap on the dimmed side: give the other side a little bounce.
function nudge(kind) {
  const zone = zones[kind].closest('.zone');
  zone.classList.remove('nudge');
  void zone.offsetWidth;
  zone.classList.add('nudge');
  setTimeout(() => zone.classList.remove('nudge'), 600);
}

function onMatch(card) {
  const pair = game.cards.filter((c) => c.id === card.id);
  const sound = pair.find((c) => c.kind === 'sound');
  // The sound card was opened first: say the name again now that the letter shows.
  if (card.kind === 'letter') playName(sound);
  audio.success();
  pair.forEach((c) => {
    const el = cardEl(c.index);
    el.classList.add('matched', 'pop');
    el.setAttribute('aria-label', `${byId.get(c.id).char}: ${byId.get(c.id).name}`);
    setTimeout(() => el.classList.replace('pop', 'done'), 1400);
  });
  lightStar();
  if (isWon(game)) setTimeout(showWin, audio.remainingMs() + 700);
}

function onMiss() {
  const open = game.open.slice();
  setTimeout(() => {
    open.forEach((i) => cardEl(i).classList.add('wrong'));
    audio.miss();
  }, 380);
  const wait = Math.max(MIN_MISS_MS, audio.remainingMs() + AFTER_SOUND_MS + 600);
  hideTimer = setTimeout(() => {
    hideOpen(game);
    updateTurn();
    open.forEach((i) => {
      cardEl(i).classList.remove('wrong');
      setUp(i, false);
    });
  }, wait);
}

function showWin() {
  audio.fanfare();
  $('win-stars').innerHTML = Array.from({ length: game.total }, (_, i) =>
    STAR_SVG.replace('class="star"', `class="star" style="animation-delay:${i * 0.12}s"`)).join('');
  $('win-text').textContent = `${game.total} זוגות ב־${game.moves} מהלכים`;
  $('win').classList.add('show');
}

// ---------- parent settings, behind a long press ----------

function bindParentButton() {
  const btn = $('parent');
  let start = 0;
  let raf = 0;
  let opened = false;

  const tick = () => {
    const p = Math.min(1, (performance.now() - start) / HOLD_MS);
    btn.style.setProperty('--p', p);
    if (p >= 1) {
      opened = true;
      reset();
      openSettings();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  const reset = () => {
    cancelAnimationFrame(raf);
    btn.style.setProperty('--p', 0);
  };

  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    opened = false;
    start = performance.now();
    raf = requestAnimationFrame(tick);
  });
  const release = () => {
    if (!start) return;
    start = 0;
    reset();
    if (!opened) hint('לחיצה ארוכה פותחת הגדרות');
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointerleave', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  // Keyboard users: Enter or Space opens it directly.
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSettings(); }
  });
}

let hintTimer = null;
function hint(text) {
  const el = $('hold-hint');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => el.classList.remove('show'), 1600);
}

function openSettings() {
  document.querySelectorAll('input[name="level"]').forEach((r) => {
    r.checked = Number(r.value) === level;
  });
  resetRestartButton();
  updateSettingsNote();
  $('settings').classList.add('show');
}

function closeSettings() {
  $('settings').classList.remove('show');
}

function updateSettingsNote() {
  $('settings-note').textContent = inProgress(game) && level !== game.total
    ? 'הרמה החדשה תתחיל במשחק הבא.' : '';
}

function resetRestartButton() {
  const btn = $('restart');
  btn.dataset.confirm = '';
  btn.textContent = 'משחק חדש';
  btn.classList.remove('danger');
}

function onRestart() {
  const btn = $('restart');
  if (inProgress(game) && !btn.dataset.confirm) {
    btn.dataset.confirm = '1';
    btn.textContent = 'בטוח? המשחק הנוכחי יימחק';
    btn.classList.add('danger');
    return;
  }
  resetRestartButton();
  closeSettings();
  newGame();
}

// ---------- layout ----------

// Sizes the cards so both sides fit the screen. Sides sit one above the other,
// or side by side when the screen is wide.
function layout() {
  if (!game) return;
  const n = game.total; // cards per side
  const rect = boardEl.getBoundingClientRect();
  const wide = rect.width > rect.height * 1.15;
  boardEl.classList.toggle('wide', wide);
  const boardPadX = 24, boardPadY = 20, zonePad = 20, zoneGap = 12;
  const innerW = rect.width - boardPadX;
  const innerH = rect.height - boardPadY;
  const zw = (wide ? (innerW - zoneGap) / 2 : innerW) - zonePad;
  const zh = (wide ? innerH : (innerH - zoneGap) / 2) - zonePad;
  const gap = 10;
  let best = { cols: 3, size: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const size = Math.min((zw - gap * (cols - 1)) / cols,
      (zh - gap * (rows - 1)) / rows / 1.12);
    if (size > best.size) best = { cols, size };
  }
  const size = Math.max(40, Math.min(130, Math.floor(best.size)));
  boardEl.style.setProperty('--cols', best.cols);
  boardEl.style.setProperty('--card', `${size}px`);
}

init().catch((e) => {
  console.error(e);
  $('loading').querySelector('p').textContent = 'משהו השתבש בטעינה. נסו לרענן.';
});
