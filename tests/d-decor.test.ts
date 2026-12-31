import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avantChangement, heureDuMoment } from '../app/src/coeur/tours.ts';

test('Le décor se réveille seulement au prochain changement', () => {
  for (const [h, m, attendu] of [[0, 0, 6 * 60], [5, 59, 1], [6, 0, 180], [12, 30, 330], [20, 0, 60], [21, 0, 540], [23, 59, 361]] as const) {
    const d = new Date(2026, 0, 15, h, m), ms = avantChangement(d);
    assert.equal(ms, attendu * 60_000, `${h}:${m}`);
    assert.notEqual(heureDuMoment(new Date(d.getTime() + ms).getHours()), heureDuMoment(h), `${h}:${m}`);
    assert.equal(heureDuMoment(new Date(d.getTime() + ms - 1000).getHours()), heureDuMoment(h));
  }
});
