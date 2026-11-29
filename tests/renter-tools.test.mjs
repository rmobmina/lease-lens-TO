// Renter tools, checked against the real data: the shortlist (storage and its side-by-side columns), the
// landlord questions, the outdated-score rule, and the slope chart's one-line-per-building summary.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import * as d3 from 'd3';
import { loadData } from './load-data.mjs';

let M, model, SL, cols, slopes, table, asks;
before(async () => {
  globalThis.d3 = d3;
  globalThis.LLC ??= { fmt: { n: (v) => String(v) }, tip: {}, hash: () => 0 };   // ui.js reads these at import
  globalThis.LL ??= { prettyCat: (c) => c };
  model = await import('../dashboard/js/model.js');
  M = model.buildModel(await loadData());
  SL = await import('../dashboard/js/shortlist.js');
  cols = await import('../dashboard/js/sections/shortlist-view.js');
  asks = await import('../dashboard/js/questions-model.js');
  slopes = await import('../dashboard/js/sections/slopes.js');
  table = await import('../dashboard/js/components/building-table.js');
});

const memStore = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('outdated scores: measured from the newest inspection in the data, flagged past 2 years', () => {
  assert.equal(M.refTime, d3.max(M.data.records, (r) => r.time));
  const cur = M.byPeriod.cur.latest;
  const stale = cur.filter((r) => model.inspectionAge(r, M).stale);
  // the current system is re-inspected about every two years: a minority of latest scores is past that
  assert.ok(stale.length > 0 && stale.length / cur.length < 0.2, `${stale.length} of ${cur.length} current scores flagged`);
  for (const r of stale) assert.ok((M.refTime - r.time) / 864e5 / 365.25 > model.STALE_YEARS);
  assert.ok(M.byPeriod.pre.latest.every((r) => model.inspectionAge(r, M).stale), 'every 2017–2023 score predates the current system');
  const fresh = cur.find((r) => !model.inspectionAge(r, M).stale);
  assert.equal(model.staleNote(fresh, M), '', 'no note for a recent score');
  assert.match(model.staleNote(stale[0], M), /years before the newest inspection/);
});

test('shortlist: saves up to four, ignores duplicates and junk, and survives blocked storage', () => {
  const s = memStore();
  assert.deepEqual(SL.load(s), []);
  for (const r of ['A', 'B', 'C', 'D']) assert.equal(SL.toggle(r, s), 'added');
  assert.equal(SL.toggle('E', s), 'full', 'a fifth is refused');
  assert.deepEqual(SL.load(s), ['A', 'B', 'C', 'D']);
  assert.equal(SL.toggle('B', s), 'removed');
  assert.deepEqual(SL.load(s), ['A', 'C', 'D']);
  s.setItem(SL.KEY, JSON.stringify(['X', 'X', 7, '', 'Y', 'Z', 'W', 'V']));
  assert.deepEqual(SL.load(s), ['X', 'Y', 'Z', 'W'], 'deduplicated, strings only, at most four');
  s.setItem(SL.KEY, '{not json');
  assert.deepEqual(SL.load(s), []);
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.equal(SL.toggle('Q', blocked), 'added');
  assert.deepEqual(SL.load(blocked), ['Q'], 'kept in memory when storage is blocked');
  SL.clear(blocked);
  assert.deepEqual(SL.load(memStore()), []);
});

test('shortlist columns: one scoring system only, the change since the previous inspection, the weakest areas', () => {
  const pm = M.byPeriod.cur;
  const withPrev = pm.pairs.at(-1);
  const c = cols.shortlistColumn(withPrev.rsn, M, 'cur');
  const evs = M.data.byRsn.get(withPrev.rsn).filter((r) => r.era === 'cur' && r.score != null).sort((a, b) => a.time - b.time);
  assert.equal(c.score, pm.latestByRsn.get(withPrev.rsn).score);
  assert.equal(c.change, evs.at(-1).score - evs.at(-2).score, 'change = latest − previous, same system');
  assert.ok(c.weakest.length <= 2 && c.weakest.every((z, i, a) => z.poor > 0 && (i === 0 || a[i - 1].poor >= z.poor)));
  assert.equal(c.poor, pm.cats.filter((k) => c && pm.latestByRsn.get(withPrev.rsn).ratings[k] != null && pm.latestByRsn.get(withPrev.rsn).ratings[k] <= 1).length);
  // a building only evaluated in the old system: no borrowed score
  const onlyPre = M.byPeriod.pre.latest.find((r) => !pm.latestByRsn.has(r.rsn));
  assert.equal(cols.shortlistColumn(onlyPre.rsn, M, 'cur').missing, true);
});

test('landlord questions: one per item rated poorly, lowest mark first, in both scoring systems', () => {
  for (const era of ['cur', 'pre']) {
    const pm = M.byPeriod[era];
    for (const r of pm.latest.slice(0, 300)) {
      const out = asks.landlordQuestions(r, pm.cats, model.itemLabel);
      const poor = pm.cats.filter((c) => r.ratings[c] != null && r.ratings[c] <= pm.P.poorMax);
      assert.deepEqual(out.map((q) => q.col).sort(), [...poor].sort());
      assert.ok(out.every((q, i, a) => q.question.endsWith('?') && (i === 0 || a[i - 1].rating <= q.rating)));
    }
  }
  const one = (col) => asks.landlordQuestions({ era: 'cur', ratings: { [col]: 1 }, naCats: [] }, [col], model.itemLabel)[0].question;
  assert.match(one('PEST CONTROL LOG'), /^Can I see the current pest control log\?$/, 'a record item asks for the record');
  assert.match(one('COMMON AREA PESTS'), /pests in the building/);
});

test('building table: every column sorts both ways, not-recorded values last', () => {
  const rows = M.byPeriod.cur.latest.slice(0, 400);
  for (const c of table.COLS) for (const dir of [1, -1]) {
    const out = table.sortBuildings(rows, { key: c.key, dir });
    assert.equal(out.length, rows.length);
    const vals = out.map((r) => c.get(r));
    const firstMissing = vals.findIndex((v) => v == null);
    if (firstMissing >= 0) assert.ok(vals.slice(firstMissing).every((v) => v == null), `${c.key} ${dir}`);
  }
});

test('slope chart: one line per building, its most recent re-inspection, split by direction', () => {
  const pairs = M.byPeriod.cur.pairs;
  const lines = slopes.latestPairs(pairs);
  assert.equal(lines.length, new Set(pairs.map((p) => p.rsn)).size, 'one line per building');
  for (const p of lines) {
    const latestOwn = d3.max(pairs.filter((q) => q.rsn === p.rsn), (q) => q.b.time);
    assert.equal(p.b.time, latestOwn);
    assert.equal(p.a.era, p.b.era, 'never across the 2023 change');
    if (lines.indexOf(p) > 300) break;   // a sample is enough for the per-building check
  }
  const S = slopes.slopeSummary(pairs);
  assert.equal(S.up.length + S.down.length + S.same.length, S.n);
  assert.ok(S.up.every((p) => p.delta > 0) && S.down.every((p) => p.delta < 0));
  assert.ok(S.upTypical.d > 0 && S.downTypical.d < 0);
  assert.equal(S.bigDrops, S.down.filter((p) => p.delta <= -10).length);
});

test('every analysis view can be opened from a link (the address decoder knows every lens)', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('../dashboard/js/main.js', import.meta.url), 'utf8');
  const ids = [...src.slice(src.indexOf('const LENSES = ['), src.indexOf('];', src.indexOf('const LENSES = ['))).matchAll(/id: '([a-z]+)'/g)].map((m) => m[1]);
  const { LENS_IDS, decodeExplore } = await import('../dashboard/js/atlas/logic.js');
  assert.ok(ids.includes('slopes'));
  for (const id of ids) {
    assert.ok(LENS_IDS.includes(id), `${id} is missing from LENS_IDS`);
    assert.equal(decodeExplore(`lens=${id}`).lens, id, `#/explore?lens=${id} opens it`);
  }
});

test('age boxes: every dated building is in exactly one era, and the quartiles are in order', () => {
  const pts = M.byPeriod.cur.latest.filter((r) => r.yearBuilt != null);
  const groups = model.ageGroups(pts);
  assert.equal(d3.sum(groups, (g) => g.n), pts.length);
  for (const g of groups.filter((x) => x.n)) {
    assert.ok(g.lo <= g.q1 && g.q1 <= g.median && g.median <= g.q3 && g.q3 <= g.hi, g.key);
    assert.ok(g.outliers.every((d) => d.score < g.lo || d.score > g.hi), g.key);
  }
});

