// Game state, independent of the page so it can be tested on its own.
// Each pair is one "letter" card and one "sound" card for the same letter id.
// States: idle (nothing open) -> one (one card open) -> two (checking a pair).

export function shuffle(list, rand = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createGame(letters, pairCount, rand = Math.random) {
  const chosen = shuffle(letters, rand).slice(0, pairCount);
  const cards = shuffle(chosen.flatMap((l) => [
    { key: `${l.id}-letter`, id: l.id, kind: 'letter' },
    { key: `${l.id}-sound`, id: l.id, kind: 'sound' },
  ]), rand).map((c, index) => ({ ...c, index, up: false, matched: false }));
  return { cards, open: [], moves: 0, pairs: 0, total: chosen.length, state: 'idle' };
}

// Opens a card. Returns what happened so the page can react:
// 'ignored' | 'opened' | 'match' | 'miss'
export function flip(game, index) {
  const card = game.cards[index];
  if (!card || game.state === 'two' || card.up || card.matched) return 'ignored';
  card.up = true;
  game.open.push(index);
  if (game.open.length === 1) {
    game.state = 'one';
    return 'opened';
  }
  game.moves += 1;
  const [a, b] = game.open.map((i) => game.cards[i]);
  if (a.id === b.id && a.kind !== b.kind) {
    a.matched = b.matched = true;
    game.pairs += 1;
    game.open = [];
    game.state = 'idle';
    return 'match';
  }
  game.state = 'two';
  return 'miss';
}

// Turns a missed pair face down again.
export function hideOpen(game) {
  game.open.forEach((i) => { game.cards[i].up = false; });
  game.open = [];
  game.state = 'idle';
}

export function isWon(game) {
  return game.pairs === game.total;
}
