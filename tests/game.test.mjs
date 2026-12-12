import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, flip, hideOpen, isWon } from '../js/game.js';

const letters = JSON.parse(readFileSync(new URL('../data/letters.json', import.meta.url))).letters;
assert.equal(letters.length, 22);
assert.equal(new Set(letters.map((l) => l.id)).size, 22);

for (const n of [6, 8, 10]) {
  const g = createGame(letters, n);
  assert.equal(g.cards.length, n * 2);
  // every chosen letter has exactly one letter card and one sound card
  for (const id of new Set(g.cards.map((c) => c.id))) {
    const kinds = g.cards.filter((c) => c.id === id).map((c) => c.kind).sort();
    assert.deepEqual(kinds, ['letter', 'sound']);
  }
}

// a full winning play-through, plus a miss and the ignored cases
const g = createGame(letters, 6);
const a = g.cards.find((c) => c.kind === 'letter');
const wrong = g.cards.find((c) => c.kind === 'sound' && c.id !== a.id);
assert.equal(flip(g, a.index), 'opened');
assert.equal(flip(g, a.index), 'ignored');           // same card twice
assert.equal(flip(g, wrong.index), 'miss');
const third = g.cards.find((c) => !c.up);
assert.equal(flip(g, third.index), 'ignored');       // locked while checking
hideOpen(g);
assert.equal(g.cards.filter((c) => c.up).length, 0);
for (const c of g.cards.filter((c) => c.kind === 'letter')) {
  const mate = g.cards.find((d) => d.id === c.id && d.kind === 'sound');
  assert.equal(flip(g, mate.index), 'opened');
  assert.equal(flip(g, c.index), 'match');
}
assert.ok(isWon(g));
assert.equal(g.moves, 7);
console.log('game tests passed');
