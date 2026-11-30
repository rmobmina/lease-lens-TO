// The inspection board's placement (board.js) and the colour each finding takes (xray-model.js findingOf).
// Pure functions, run against synthetic plans and the real City massing (dashboard/data/massing).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeBoard, placeOnHull, boardFits, BOARD } from '../dashboard/js/xray/board.js';
import { cleanRing, wingFrames, innerFrame, area, convexHull, pointInPoly } from '../dashboard/js/xray/footprint.js';
import { findingOf, scaleFor } from '../dashboard/js/xray-model.js';
import { loadData } from './load-data.mjs';

before(loadData);   // item names come from the site's shared loader (LL), as in the browser

// ---- colours ---------------------------------------------------------------------------------------

test('a finding takes its OWN rating class, from the same item as its panel row; 0 is a rating, N/A is not evaluated', () => {
  const S = scaleFor('cur');
  const item = (col, rating, status = 'rated') => ({ col, rating, status, poor: rating != null && rating <= S.poorMax });
  // 20 Prince Arthur Ave: steps 3 of 3 (blue), stairwell walls 1 of 3, in a category with "Some" poor ratings
  assert.equal(findingOf(item('STAIRWELL - LANDING AND STEPS', 3), 'shared', S).cls, 'p3');
  assert.equal(findingOf(item('STAIRWELL - WALLS AND CEILING', 1), 'shared', S).cls, 'p1');
  // 135 Rose Ave: electrical 3 of 3 stays blue in a "Concentrated" category; elevator cosmetics 1 of 3
  assert.equal(findingOf(item('ELECTRICAL SERVICES / OUTLETS', 3), 'systems', S).cls, 'p3');
  assert.equal(findingOf(item('ELEVATOR COSMETICS', 1), 'systems', S).cls, 'p1');
  // every rating, and no rating
  assert.deepEqual([0, 1, 2, 3].map((r) => findingOf(item('CLEANING LOG', r), 'records', S).cls), ['p0', 'p1', 'p2', 'p3']);
  const zero = findingOf(item('ELECTRICAL SAFETY PLAN', 0), 'records', S);
  assert.equal(zero.num, 0);
  assert.equal(zero.text, 'Rated 0 of 3');
  for (const status of ['na', 'blank']) {
    const f = findingOf(item('RETAINING WALLS', null, status), 'grounds', S);
    assert.equal(f.cls, 'na');
    assert.equal(f.num, null);
    assert.equal(f.text, status === 'na' ? 'Not applicable' : 'Not recorded');
  }
  // the 2017 – 2023 scale too: 1 is the lowest mark, 5 the top
  const P = scaleFor('pre');
  assert.deepEqual([1, 2, 3, 4, 5].map((r) => findingOf({ col: 'STAIRWELLS', rating: r, status: 'rated' }, 'shared', P).cls), ['p0', 'p1', 'p2', 'p2', 'p3']);
  // the target travels with the finding: steps and walls are different objects
  assert.notEqual(findingOf(item('STAIRWELL - LANDING AND STEPS', 3), 'shared', S).target, findingOf(item('STAIRWELL - WALLS AND CEILING', 1), 'shared', S).target);
});

// ---- board placement ---------------------------------------------------------------------------------

// a U-shaped plan opening south (−y): two wings either side of a 10 m wide recess, 12 m deep
const U = { rings: [[0, 0, 8, 0, 8, 12, 18, 12, 18, 0, 26, 0, 26, 24, 0, 24]], base: 0, top: 30 };

test('a spot in a recess between two wings is rejected: a projecting wing would hide part of the board', () => {
  // in the middle of the recess, 3 m from its back wall: clear of the walls, but walled in on both sides
  assert.equal(boardFits({ at: [13, 9], along: [1, 0], out: [0, -1], bodies: [U] }), false);
  // in front of the whole building, clear of everything
  assert.equal(boardFits({ at: [13, -4], along: [1, 0], out: [0, -1], bodies: [U] }), true);
  // too close to a wall (balconies stand ~1.5 m proud of the footprint)
  assert.equal(boardFits({ at: [4, -1.2], along: [1, 0], out: [0, -1], bodies: [U] }), false);
});

test('placement steps past a recess to a spot where the whole board is in the open', () => {
  // stepping out from the middle of the recess (the old rule) would put it at y ≈ 9
  const p = placeBoard({ origin: [13, 18], along: [1, 0], out: [0, -1], offsets: [0, -3, 3, -6, 6, -9, 9], bodies: [U] });
  assert.equal(p.fits, true);
  assert.ok(boardFits({ at: p.at, along: [1, 0], out: [0, -1], bodies: [U] }));
  assert.ok(p.at[1] < 0 || p.at[0] < 8 - BOARD.half || p.at[0] > 18 + BOARD.half, `board at ${p.at} is still in the recess`);
});

test('across real buildings, the board finds a clear, open spot for most footprints', () => {
  let n = 0, ok = 0;
  const misses = [];
  for (let k = 0; k < 64; k += 4) {
    const shard = JSON.parse(readFileSync(new URL(`../dashboard/data/massing/${k}.json`, import.meta.url)));
    for (const e of Object.values(shard).slice(0, 25)) {
      if (e.provenance !== 'massing' || !e.masses?.length) continue;
      const bodies = e.masses.filter((m) => !m.roof).map((m) => ({ ...m, rings: m.rings.map(cleanRing).filter((r) => r.length >= 6) })).filter((m) => m.rings.length);
      if (!bodies.length) continue;
      const main = bodies.reduce((a, b) => (Math.abs(area(b.rings[0])) > Math.abs(area(a.rings[0])) ? b : a));
      const F = wingFrames(main.rings)[0] ?? innerFrame(main.rings);
      const s = F.vy <= 0 ? 1 : -1;
      const ctx = (e.context ?? []).map((c) => cleanRing(c.r)).filter((r) => r.length >= 6);
      const offs = [-0.45, -0.7, -0.2, 0, 0.3, 0.6].map((t) => t * F.A);
      const pts = bodies.flatMap((m) => { const r = m.rings[0], o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; });
      const p = placeBoard({ origin: [F.cx, F.cy], along: [F.ux, F.uy], out: [F.vx * s, F.vy * s], offsets: offs, bodies, context: ctx, hull: convexHull(pts) });
      n++;
      if (p.fits) ok++; else misses.push(e.rsn);
    }
  }
  assert.ok(n > 100, `only ${n} buildings sampled`);
  // with the outline search, dense sites rarely leave no open spot; the viewer's overlay covers those
  assert.ok(ok / n > 0.95, `${ok} of ${n} placed in the open (misses: ${misses.slice(0, 10).join(', ')})`);
});

test('when the street face has no open spot (39 Niagara St), the board goes to a side of the outline, never into a recess', () => {
  // the U opens south; a neighbour stands across the whole south side, so no street offset fits
  const neighbour = [-20, -14, 46, -14, 46, -3.5, -20, -3.5];
  const hull = convexHull([[0, 0], [8, 0], [8, 12], [18, 12], [18, 0], [26, 0], [26, 24], [0, 24]]);
  const street = placeBoard({ origin: [13, 18], along: [1, 0], out: [0, -1], offsets: [0, -3, 3, -6, 6, -9, 9], bodies: [U], context: [neighbour], hull });
  assert.equal(street.fits, true, 'falls through to the outline search');
  assert.ok(street.hull, 'placed by the outline search');
  // never in the recess, never on the neighbour, and the whole board clear of the building
  assert.ok(!(street.at[0] > 8 - BOARD.half && street.at[0] < 18 + BOARD.half && street.at[1] > -1 && street.at[1] < 12), `board at ${street.at} is in the recess`);
  assert.ok(!pointInPoly(street.at[0], street.at[1], [neighbour]));
  const along = [Math.cos(street.ang), Math.sin(street.ang)];
  const out = [street.at[0] - street.wall[0], street.at[1] - street.wall[1]];
  const l = Math.hypot(...out);
  assert.ok(boardFits({ at: street.at, along, out: [out[0] / l, out[1] / l], bodies: [U], context: [neighbour] }));
  // the leader meets a real wall straight behind the board
  assert.ok(pointInPoly(street.wall[0], street.wall[1], U.rings), 'leader ends on the building');
  // with no outline given, the old fallback is kept (and says it doesn't fit)
  assert.equal(placeOnHull({ hull: [], out: [0, -1], bodies: [U] }), null);
});
