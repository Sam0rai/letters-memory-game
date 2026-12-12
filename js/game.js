// Game state, independent of the page so it can be tested on its own.
// The board has two sides: letter cards and sound cards. A turn is one card
// from each side, so every open pair is a real guess.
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
  const side = (kind) => shuffle(chosen, rand).map((l) => ({ id: l.id, kind }));
  const cards = [...side('letter'), ...side('sound')]
    .map((c, index) => ({ ...c, key: `${c.id}-${c.kind}`, index, up: false, matched: false }));
  return { cards, open: [], moves: 0, pairs: 0, total: chosen.length, state: 'idle' };
}

// Opens a card. Returns what happened so the page can react:
// 'ignored' | 'locked' | 'opened' | 'match' | 'miss'
// 'locked' means a second card from the same side was tapped: a turn is one
// card from each side, so nothing happens until a card from the other side.
export function flip(game, index) {
  const card = game.cards[index];
  if (!card || game.state === 'two' || card.up || card.matched) return 'ignored';
  if (lockedKind(game) === card.kind) return 'locked';
  card.up = true;
  game.open.push(index);
  if (game.open.length === 1) {
    game.state = 'one';
    return 'opened';
  }
  game.moves += 1;
  const [a, b] = game.open.map((i) => game.cards[i]);
  if (a.id === b.id) {
    a.matched = b.matched = true;
    game.pairs += 1;
    game.open = [];
    game.state = 'idle';
    return 'match';
  }
  game.state = 'two';
  return 'miss';
}

// The side that can't be opened right now: the side of the one open card.
export function lockedKind(game) {
  return game.state === 'one' ? game.cards[game.open[0]].kind : null;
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

export function inProgress(game) {
  return !!game && game.moves > 0 && !isWon(game);
}
