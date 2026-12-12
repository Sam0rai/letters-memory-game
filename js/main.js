import { createGame, flip, hideOpen, isWon } from './game.js';
import { AudioBank } from './audio.js';

const MISS_DELAY_MS = 1100;   // how long a wrong pair stays open
const LEVEL_KEY = 'otiyot.level';

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const levelEl = $('level');

const SPEAKER_SVG = `<svg class="speaker" viewBox="0 0 24 24" aria-hidden="true">
  <path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/>
  <path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
    d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>
</svg>`;

let letters = [];
let byId = new Map();
let game = null;
let hideTimer = null;
const audio = new AudioBank();

async function init() {
  const res = await fetch('data/letters.json');
  letters = (await res.json()).letters;
  byId = new Map(letters.map((l) => [l.id, l]));

  const saved = localStorage.getItem(LEVEL_KEY);
  if (saved && [...levelEl.options].some((o) => o.value === saved)) levelEl.value = saved;

  const failed = await audio.load(letters);
  $('loading').classList.remove('show');
  if (failed) console.warn(`${failed} audio clip(s) missing`);

  levelEl.addEventListener('change', () => {
    localStorage.setItem(LEVEL_KEY, levelEl.value);
    newGame();
  });
  $('restart').addEventListener('click', newGame);
  $('again').addEventListener('click', () => { $('win').classList.remove('show'); newGame(); });
  window.addEventListener('resize', layout);

  newGame();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW:', e));
  }
}

function newGame() {
  clearTimeout(hideTimer);
  game = createGame(letters, Number(levelEl.value));
  boardEl.innerHTML = '';
  game.cards.forEach((card) => boardEl.appendChild(renderCard(card)));
  updateStats();
  layout();
}

function renderCard(card) {
  const l = byId.get(card.id);
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `card ${card.kind}`;
  el.dataset.index = card.index;
  el.setAttribute('aria-label', 'קלף סגור');
  const face = card.kind === 'letter'
    ? `<span class="letter">${l.char}</span>`
    : `${SPEAKER_SVG}<span class="caption"></span>`;
  el.innerHTML = `<span class="inner">
      <span class="side back" aria-hidden="true">?</span>
      <span class="side front">${face}</span>
    </span>`;
  el.addEventListener('click', () => onTap(card.index));
  return el;
}

function cardEl(index) {
  return boardEl.children[index];
}

function playSound(card) {
  const el = cardEl(card.index);
  el.classList.add('playing');
  audio.play(card.id, () => el.classList.remove('playing'));
}

function onTap(index) {
  audio.unlock();
  const card = game.cards[index];

  // A matched sound card plays its name again, for practice.
  if (card.matched) {
    if (card.kind === 'sound') playSound(card);
    return;
  }

  const result = flip(game, index);
  if (result === 'ignored') return;

  const el = cardEl(index);
  el.classList.add('up');
  el.setAttribute('aria-label', card.kind === 'letter'
    ? `האות ${byId.get(card.id).char}` : 'צליל');
  if (card.kind === 'sound') playSound(card);

  if (result === 'match') {
    game.cards.filter((c) => c.matched && c.id === card.id).forEach((c) => {
      const e = cardEl(c.index);
      e.classList.add('matched');
      if (c.kind === 'sound') e.querySelector('.caption').textContent = byId.get(c.id).name;
    });
    updateStats();
    if (isWon(game)) setTimeout(showWin, 700);
  } else if (result === 'miss') {
    updateStats();
    hideTimer = setTimeout(() => {
      const open = game.open.slice();
      hideOpen(game);
      open.forEach((i) => {
        const e = cardEl(i);
        e.classList.remove('up');
        e.setAttribute('aria-label', 'קלף סגור');
      });
    }, MISS_DELAY_MS);
  }
}

function updateStats() {
  $('moves').textContent = game.moves;
  $('pairs').textContent = game.pairs;
  $('total').textContent = game.total;
}

function showWin() {
  $('win-text').textContent = `מצאת את כל ${game.total} הזוגות ב־${game.moves} מהלכים.`;
  $('win').classList.add('show');
}

// Picks a grid shape for the card count and sizes cards to fit the screen.
function layout() {
  if (!game) return;
  const n = game.cards.length;
  const rect = boardEl.getBoundingClientRect();
  const w = rect.width - 24;
  const h = rect.height - 24;
  const gap = 10;
  let best = { cols: 3, size: 0 };
  for (let cols = 2; cols <= 6; cols++) {
    const rows = Math.ceil(n / cols);
    const size = Math.min((w - gap * (cols - 1)) / cols,
      (h - gap * (rows - 1)) / rows / 1.15);
    if (size > best.size) best = { cols, size };
  }
  const size = Math.max(44, Math.min(140, Math.floor(best.size)));
  document.documentElement.style.setProperty('--cols', best.cols);
  document.documentElement.style.setProperty('--card', `${size}px`);
}

init().catch((e) => {
  console.error(e);
  $('loading').querySelector('p').textContent = 'משהו השתבש בטעינה. נסו לרענן.';
});
