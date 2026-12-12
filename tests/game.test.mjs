import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, flip, hideOpen, isWon, inProgress, lockedKind } from '../js/game.js';

const letters = JSON.parse(readFileSync(new URL('../data/letters.json', import.meta.url))).letters;
assert.equal(letters.length, 22);
assert.equal(new Set(letters.map((l) => l.id)).size, 22);

for (const n of [4, 6, 8, 10]) {
  const g = createGame(letters, n);
  assert.equal(g.cards.length, n * 2);
  // letters first, then sounds; each chosen letter once on each side
  assert.ok(g.cards.slice(0, n).every((c) => c.kind === 'letter'));
  assert.ok(g.cards.slice(n).every((c) => c.kind === 'sound'));
  for (const id of new Set(g.cards.map((c) => c.id))) {
    const kinds = g.cards.filter((c) => c.id === id).map((c) => c.kind).sort();
    assert.deepEqual(kinds, ['letter', 'sound']);
  }
  g.cards.forEach((c, i) => assert.equal(c.index, i));
}

const g = createGame(letters, 6);
const L = g.cards.filter((c) => c.kind === 'letter');
const S = g.cards.filter((c) => c.kind === 'sound');
assert.ok(!inProgress(g));

// a second card from the same side is locked until the other side is opened
assert.equal(lockedKind(g), null);
assert.equal(flip(g, L[1].index), 'opened');
assert.equal(lockedKind(g), 'letter');
assert.equal(flip(g, L[0].index), 'locked');
assert.equal(L[0].up, false);
assert.equal(L[1].up, true);
assert.equal(g.moves, 0);
assert.equal(flip(g, L[1].index), 'ignored');

// a miss locks the board until hideOpen
const wrong = S.find((c) => c.id !== L[1].id);
assert.equal(flip(g, wrong.index), 'miss');
assert.equal(g.moves, 1);
assert.ok(inProgress(g));
assert.equal(flip(g, S.find((c) => !c.up).index), 'ignored');
hideOpen(g);
assert.equal(g.cards.filter((c) => c.up).length, 0);

// win: open the sound first, then its letter
for (const s of S) {
  const mate = L.find((l) => l.id === s.id);
  assert.equal(flip(g, s.index), 'opened');
  assert.equal(flip(g, mate.index), 'match');
}
assert.ok(isWon(g));
assert.ok(!inProgress(g));
assert.equal(g.moves, 7);
console.log('game tests passed');
