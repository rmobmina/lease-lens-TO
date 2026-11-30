// Inspection fingerprint: data transformations only (no DOM, no drawing).
//
// What the data says about the 2023+ item ratings (checked against the CSV, see the
// process book in docs/process-book/inspection-fingerprint.md):
//   - Each evaluation (one row = one building on one inspection date) rates up to 50 items.
//   - Values are 0, 1, 2, 3 or "N/A". 3 is the top mark: the proactive score tracks
//     100 × (mean item rating ÷ 3) (r = 0.97 between mean rating and overall score).
//   - "NO OF AREAS EVALUATED" equals the number of items that are not N/A, so N/A means
//     "not assessed / doesn't apply", NOT a low mark. N/A is never counted as a problem here.
//   - The City's open data page doesn't publish words for each value, so we describe ratings
//     by number ("rated 1 of 3") rather than inventing labels such as "failed".
//
// Unit of analysis: each building's LATEST evaluation in the current scoring system
// (the same rule the rest of the dashboard uses). Earlier inspections are not averaged in.

import { PERIODS } from './model.js';
import { ZONE_ORDER, zoneByKey } from './xray-model.js';

export const SCALE_MAX = 3;
export const LOW_MAX = 1;          // "low mark" = rated 0 or 1, the two lowest marks
export const UNCOMMON_SHARE = 0.05; // a low mark is "uncommon" if < 5% of rated buildings get one on that item

// The five inspection categories are the Building X-Ray's (xray-model.js): same names, same items and same order
// on every screen, so what a reader sees in one view can be found in the other.
const ZONES = ZONE_ORDER.map((k) => zoneByKey.get(k));
export const FP_GROUPS = ZONES.map((z) => ({ key: z.key, short: z.short, label: z.label, note: z.note, items: [...z.items.cur] }));

// Per item: how every building's latest evaluation rated it.
// Denominator for every share = buildings where the item was rated (N/A and blank excluded).
export function itemStats(latest, cats, labelFn) {
  const known = new Set(FP_GROUPS.flatMap((g) => g.items));
  const groups = FP_GROUPS.map((g) => ({ ...g, items: g.items.filter((c) => cats.includes(c)) }));   // a copy: sorted below
  const unassigned = cats.filter((c) => !known.has(c));
  if (unassigned.length) {
    // A future file with new columns still renders; the extra items are shown, not dropped.
    console.warn('Fingerprint: items without a group', unassigned);
    groups.push({ key: 'other', label: 'Other items', note: 'Items added to the data after this view was designed', items: unassigned });
  }
  const stats = new Map();
  for (const g of groups) {
    for (const col of g.items) {
      const dist = [0, 0, 0, 0];
      let na = 0, blank = 0;
      for (const r of latest) {
        const v = r.ratings[col];
        if (v == null) { if (r.naCats.includes(col)) na++; else blank++; continue; }
        if (v >= 0 && v <= SCALE_MAX) dist[v]++;
      }
      const rated = dist[0] + dist[1] + dist[2] + dist[3];
      stats.set(col, {
        col, group: g.key, groupLabel: g.label, label: labelFn(col), official: LL.prettyCat(col),
        dist, rated, na, blank,
        lowShare: rated ? (dist[0] + dist[1]) / rated : 0,       // rated 0 or 1
        belowTopShare: rated ? (rated - dist[3]) / rated : 0,    // rated 2 or lower
        zeroShare: rated ? dist[0] / rated : 0,
      });
    }
    // Stable order inside each group: most often low-rated first, so every fingerprint
    // (and the Toronto overview) puts the same item in the same place.
    g.items.sort((a, b) => stats.get(b).lowShare - stats.get(a).lowShare || stats.get(b).belowTopShare - stats.get(a).belowTopShare || d3.ascending(a, b));
  }
  return { groups, stats };
}

// One building's fingerprint: the latest evaluation laid out on the shared grid.
export function buildingProfile(rec, layout) {
  const groups = layout.groups.map((g) => {
    const items = g.items.map((col) => {
      const s = layout.stats.get(col);
      const rating = rec.ratings[col];
      const status = rating != null ? 'rated' : rec.naCats.includes(col) ? 'na' : 'blank';
      const low = rating != null && rating <= LOW_MAX;
      return { col, rating, status, low, uncommon: low && s.lowShare < UNCOMMON_SHARE, stat: s };
    });
    const rated = items.filter((i) => i.status === 'rated');
    return { key: g.key, label: g.label, note: g.note, items, rated: rated.length, low: rated.filter((i) => i.low).length, belowTop: rated.filter((i) => i.rating < SCALE_MAX).length };
  });
  const all = groups.flatMap((g) => g.items);
  const rated = all.filter((i) => i.status === 'rated');
  return {
    rec, groups, era: rec.era, scale: SCALES.cur,
    rated: rated.length,
    na: all.filter((i) => i.status === 'na').length,
    low: rated.filter((i) => i.low),
    uncommon: rated.filter((i) => i.uncommon),
    belowTop: rated.filter((i) => i.rating < SCALE_MAX).length,
  };
}

// ---- the two scoring systems -----------------------------------------------------------------------------
// Each system's rating scale; "low" is the dashboard's own cut-off for that system (model.js PERIODS).
export const SCALES = {
  cur: { era: 'cur', min: 0, max: 3, lowMax: PERIODS.cur.poorMax, system: '2023 – now', range: '0–3' },
  pre: { era: 'pre', min: 1, max: 5, lowMax: PERIODS.pre.poorMax, system: '2017 – 2023', range: '1–5' },
};

// Where the 2017 – 2023 system's 20 items sit among the five categories (again the X-Ray's placement). This lets a
// pair from the two systems be read category by category; it is NOT an item-for-item match. The two systems share
// only one item identifier (GRAFFITI), and rate it on different scales, so no rating is ever compared across them.
export const FP_PRE_PLACE = Object.fromEntries(ZONES.map((z) => [z.key, z.items.pre]));

// A building evaluated only under the 2017 – 2023 system, laid out on the same five areas (its own items, in the
// order above). Same shape as buildingProfile, so every view draws both the same way.
export function eraProfile(rec, cats, labelFn) {
  const S = SCALES[rec.era];
  const naSet = new Set(rec.naCats ?? []);
  const groups = FP_GROUPS.map((g) => {
    const items = (FP_PRE_PLACE[g.key] ?? []).filter((c) => cats.includes(c)).map((col) => {
      const rating = rec.ratings[col] ?? null;
      const status = rating != null ? 'rated' : naSet.has(col) ? 'na' : 'blank';
      const low = rating != null && rating <= S.lowMax;
      return { col, rating, status, low, uncommon: false, stat: { col, label: labelFn(col), groupLabel: g.label, official: LL.prettyCat(col) } };
    });
    const rated = items.filter((i) => i.status === 'rated');
    return { key: g.key, label: g.label, note: g.note, items, rated: rated.length, low: rated.filter((i) => i.low).length, belowTop: rated.filter((i) => i.rating < S.max).length };
  });
  const all = groups.flatMap((g) => g.items);
  const rated = all.filter((i) => i.status === 'rated');
  return { rec, groups, era: rec.era, scale: S, rated: rated.length, na: all.filter((i) => i.status === 'na').length, low: rated.filter((i) => i.low), uncommon: [], belowTop: rated.filter((i) => i.rating < S.max).length };
}

// ---- every item, side by side ------------------------------------------------------------------------------
// One row per inspection item, grouped by area. Items are matched by their inspection identifier (the City's
// column name), so an item keeps its row even when only one building has a rating for it. Each side's cell:
//   rated    a real rating (0 is a rating, never "missing"); `low` uses that building's own system
//   na       the item doesn't apply / wasn't assessed (N/A)
//   blank    nothing was recorded
//   absent   the item isn't part of that building's scoring system
// `comparable`: both sides rated on the same scale (same system). Only comparable rows can count as "rated
// differently"; a low rating on either side always counts as "rated low in either building".
export const ITEM_FILTERS = ['all', 'diff', 'low'];
// One row per item group comparing two buildings' ratings.
export function pairRows(pa, pb) {
  const sameSystem = pa.era === pb.era;
  return pa.groups.map((ga, gi) => {
    const gb = pb.groups[gi];
    const ia = new Map(ga.items.map((i) => [i.col, i])), ib = new Map(gb.items.map((i) => [i.col, i]));
    const cols = [...ga.items.map((i) => i.col), ...gb.items.map((i) => i.col).filter((c) => !ia.has(c))];
    const cell = (it) => (it ? { status: it.status, rating: it.rating, low: it.low, uncommon: it.uncommon } : { status: 'absent', rating: null, low: false, uncommon: false });
    const rows = cols.map((col) => {
      const a = cell(ia.get(col)), b = cell(ib.get(col));
      const stat = (ia.get(col) ?? ib.get(col)).stat;
      const comparable = sameSystem && a.status === 'rated' && b.status === 'rated';
      return {
        col, stat, label: stat.label, a, b, comparable,
        diff: comparable && a.rating !== b.rating,
        low: a.low || b.low,
        system: ia.has(col) && ib.has(col) ? 'both' : ia.has(col) ? pa.era : pb.era,
      };
    });
    return { key: ga.key, label: ga.label, a: { low: ga.low, rated: ga.rated }, b: { low: gb.low, rated: gb.rated }, rows };
  });
}
// True when a row passes the comparison filter.
export const rowMatches = (row, filter) => (filter === 'diff' ? row.diff : filter === 'low' ? row.low : true);

// The one-line observation under the two summaries, as data (the view words it). Score wording only when the two
// systems are comparable; with equal scores it points at the clearest inspection difference, if there is one.
export function pairObservation(pa, pb) {
  if (pa.era !== pb.era) return { kind: 'systems' };
  const groups = pairRows(pa, pb);
  const rows = groups.flatMap((g) => g.rows);
  const gap = pa.rec.score - pb.rec.score;
  if (gap) return { kind: 'scores', hi: gap > 0 ? 'a' : 'b', points: Math.abs(gap) };
  const nA = pa.low.length, nB = pb.low.length;
  // the area where the low-rated counts differ most (by count, then share)
  const area = d3.greatest(groups.filter((g) => g.a.low !== g.b.low), (g) => Math.abs(g.a.low - g.b.low) * 1000 + Math.abs((g.a.rated ? g.a.low / g.a.rated : 0) - (g.b.rated ? g.b.low / g.b.rated : 0)));
  if (nA !== nB) return { kind: 'same-score-lows', area: area ?? null };
  const sharedLow = rows.filter((r) => r.a.low && r.b.low).length;
  if (nA && sharedLow < nA) return { kind: 'same-score-items', sharedLow };
  return { kind: 'same', diffRows: rows.filter((r) => r.diff).length };
}

// Which of the four rating steps a mark is on its own system's scale, worst first:
//   lowest · low (the two "low" marks) · mid (below the top mark) · top
export const RATING_STEPS = ['lowest', 'low', 'mid', 'top'];
// Which step of the scale a rating falls on: lowest, low, mid or top.
export const ratingStep = (v, S) => (v <= S.lowMax ? (v === S.min ? 'lowest' : 'low') : v === S.max ? 'top' : 'mid');
// How many rated items fall on each step of the scale.
export function stepCounts(items, S) {
  const n = { lowest: 0, low: 0, mid: 0, top: 0 };
  for (const i of items) if (i.status === 'rated') n[ratingStep(i.rating, S)]++;
  return n;
}

// The paired profile (sections/fp-profile.js): one row per category for two buildings, showing the FULL spread of
// ratings (not only the low ones), so a building with nothing rated low still shows where its points went.
//   mix     = how many rated items are on each step
//   share   = items rated low ÷ items rated in that category (null if it wasn't rated: never 0)
//   strong  = the (at most two) categories where the buildings differ most. One is emphasised only if the
//             low-rated counts differ, so equal rows are never made to look different.
export function pairedProfile(pa, pb) {
  const side = (g, S) => ({ low: g.low, rated: g.rated, share: g.rated ? g.low / g.rated : null, mix: stepCounts(g.items, S), items: g.items });
  const rows = pa.groups.map((ga, i) => ({ key: ga.key, label: ga.label, a: side(ga, pa.scale), b: side(pb.groups[i], pb.scale) }));
  const gap = (r) => Math.abs((r.a.share ?? 0) - (r.b.share ?? 0));
  const ranked = rows.filter((r) => r.a.low !== r.b.low && gap(r) > 0).sort((x, y) => gap(y) - gap(x) || x.key.localeCompare(y.key));
  const strong = new Set(ranked.slice(0, 2).map((r) => r.key));
  for (const r of rows) r.strong = strong.has(r.key);
  return { rows };
}

// How different two profiles are: sum of rating gaps on items both buildings had rated,
// plus a bonus for low marks that only one of them has. Used only to pick telling examples.
export function profileDistance(a, b, cats) {
  let d = 0;
  for (const c of cats) {
    const x = a.ratings[c], y = b.ratings[c];
    if (x == null || y == null) continue;
    d += Math.abs(x - y) + ((x <= LOW_MAX) !== (y <= LOW_MAX) ? 2 : 0);
  }
  return d;
}

// How many items a record has rated low.
const lowCount = (r, cats) => cats.reduce((n, c) => n + (r.ratings[c] != null && r.ratings[c] <= LOW_MAX ? 1 : 0), 0);
// Sort records by RSN.
const byRsn = (a, b) => d3.ascending(a.rsn, b.rsn);

// Overall scores held by at least two buildings (so a same-score pair exists).
export function scoreOptions(latest) {
  return d3.rollups(latest, (v) => v.length, (r) => r.score).filter(([, n]) => n >= 2).sort((a, b) => b[0] - a[0]).map(([score, n]) => ({ score, n }));
}

// Example pairs with the SAME overall score: the k-th building with the most low marks
// next to the k-th building with the fewest (ties broken by how different they look).
// Deterministic, so the default view is the same for every reader.
export function sameScorePairs(latest, score, cats) {
  const pool = latest.filter((r) => r.score === score);
  if (pool.length < 2) return [];
  const ranked = pool.map((r) => ({ r, low: lowCount(r, cats) })).sort((a, b) => b.low - a.low || byRsn(a.r, b.r));
  const pairs = [];
  const used = new Set();
  for (const { r: a, low } of ranked) {
    if (used.has(a.rsn)) continue;
    const rest = ranked.filter((x) => !used.has(x.r.rsn) && x.r.rsn !== a.rsn && x.low < low);
    if (!rest.length) break;
    const minLow = d3.min(rest, (x) => x.low);
    const b = d3.greatest(rest.filter((x) => x.low === minLow), (x) => profileDistance(a, x.r, cats))?.r;
    if (!b) break;
    used.add(a.rsn); used.add(b.rsn);
    pairs.push([a, b]);
  }
  return pairs;
}

// For a building chosen by the reader: another building with the same score and the most
// different profile. Falls back to the nearest score (within 1 point) if no exact match.
// The suggested partner for a building the reader brought (from its Building Inspection, or typed in): a
// building with exactly the same overall score in the same scoring system, the one whose ratings differ most.
// No exact match means no suggestion (null): the comparison then waits for the reader to choose Building B.
export function sameScoreMatch(rec, latest, cats) {
  const pool = latest.filter((r) => r.rsn !== rec.rsn && r.era === rec.era && r.score === rec.score);
  return pool.length ? d3.greatest(pool, (r) => profileDistance(rec, r, cats)) : null;
}

// The building with this one's score (or within one point) whose categories differ most.
export function contrastFor(rec, latest, cats) {
  for (const tol of [0, 1]) {
    const pool = latest.filter((r) => r.rsn !== rec.rsn && Math.abs(r.score - rec.score) <= tol);
    if (pool.length) return d3.greatest(pool, (r) => profileDistance(rec, r, cats) - Math.abs(r.score - rec.score) * 10);
  }
  return null;
}

// Headline numbers for the Toronto overview, all computed (never typed in).
export function cityFindings(layout) {
  const items = [...layout.stats.values()].filter((s) => s.rated >= 30);
  const physical = items.filter((s) => s.group !== 'records');
  const records = items.filter((s) => s.group === 'records');
  return {
    belowTop: [...physical].sort((a, b) => b.belowTopShare - a.belowTopShare).slice(0, 4),
    recordsLow: [...records].sort((a, b) => b.lowShare - a.lowShare).slice(0, 2),
  };
}
