// Data model for the Lease Lens dashboard.
// Takes the normalized records from shared/js/data.js (LL.loadAll) and derives
// everything the five sections need. No values are altered here: we only choose
// which records answer each question, and every choice is described on the page.

// Same anomaly flags the explorer's "exclude flagged anomalies" option removes.
export const EXCLUDED_FLAGS = ['created-in-error', 'no-ratings', 'duplicate-rsn-date'];

// The 2023 methodology change makes scores from the two files incomparable,
// so every view shows ONE scoring period at a time.
export const PERIODS = {
  cur: { key: 'cur', label: '2023 – present', long: 'current scoring system (2023 – present)', scale: '0–3', poorMax: 1, poorText: '0 or 1 on the 0–3 scale' },
  pre: { key: 'pre', label: '2017 – 2023', long: 'previous scoring system (2017 – 2023)', scale: '1–5', poorMax: 2, poorText: '1 or 2 on the 1–5 scale' },
};

// Readable names for inspection items whose official names are abbreviated.
// The official name is still shown in tooltips.
const FRIENDLY = {
  'EXT. RECEPTACLE STORAGE AREA': 'Outdoor garbage storage area',
  'INT. RECEPTACLE STORAGE AREA': 'Indoor garbage storage area',
  'ABANDONED EQUIP./DERELICT VEH.': 'Abandoned equipment / vehicles',
  'STORAGE AREAS/LOCKERS MAINT.': 'Storage areas and lockers',
  'INT. HALLWAY - WALLS / CEILING': 'Hallway walls and ceilings',
  'INTERIOR HALLWAY FLOORS': 'Hallway floors',
  'INT. LOBBY / HALLWAY LIGHTING': 'Lobby and hallway lighting',
  'INT. HANDRAIL / GUARD - SAFETY': 'Handrails and guards (safety)',
  'INT. HANDRAIL / GUARD - MAINT.': 'Handrails and guards (upkeep)',
  'STAIRWELL - WALLS AND CEILING': 'Stairwell walls and ceilings',
  'STAIRWELL - LANDING AND STEPS': 'Stairwell landings and steps',
  'LOBBY - WALLS AND CEILING': 'Lobby walls and ceilings',
  'CATCH BASINS / STORM DRAINAGE': 'Catch basins and storm drainage',
  'ELECTRICAL SERVICES / OUTLETS': 'Electrical services and outlets',
  'CHUTE ROOMS - MAINTENANCE': 'Garbage chute rooms',
  'GARBAGE/COMPACTOR ROOM': 'Garbage / compactor room',
  'BUILDING EXTERIOR': 'Building exterior',
  INTERNAL_GUARDS_HANDRAILS: 'Interior guards and handrails',
  INTERIOR_WALL_CEILING_FLOOR: 'Interior walls, ceilings and floors',
  WATER_PEN_EXT_BLDG_ELEMENTS: 'Water penetration (exterior)',
  GARBAGE_BIN_STORAGE_AREA: 'Garbage bin storage area',
  ENTRANCE_DOORS_WINDOWS: 'Entrance doors and windows',
  STORAGE_AREAS_LOCKERS: 'Storage areas and lockers',
};
// An inspection item's readable name.
export const itemLabel = (col) => {
  if (FRIENDLY[col]) return FRIENDLY[col];
  const s = LL.prettyCat(col).toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

// 2023+ items that check paperwork or postings rather than physical conditions.
// This grouping is ours (based on the item names) and is explained in the section notes.
const RECORD_ITEM = /\b(LOG|PLAN)$|NOTIFICATION BOARD|EMERGENCY CONTACT SIGN|NUMBERING OF PROPERTY/;
// True for record items (logs, plans and signs) rather than physical items.
export const isRecordItem = (col) => RECORD_ITEM.test(col);

// Each building's most recent evaluation.
export function latestPerBuilding(recs) {
  const m = new Map();
  for (const r of recs) { const p = m.get(r.rsn); if (!p || r.time > p.time) m.set(r.rsn, r); }
  return [...m.values()];
}

// Consecutive evaluations of the same building (RSN) within one period. Same logic as
// the explorer's pairs() with cross-period pairs excluded.
export function reinspectionPairs(recs) {
  const out = [];
  for (const [, evs] of d3.group(recs, (r) => r.rsn)) {
    const s = [...evs].sort((a, b) => a.time - b.time);
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i];
      out.push({ rsn: a.rsn, a, b, delta: b.score - a.score, days: (b.time - a.time) / 864e5 });
    }
  }
  return out;
}

// One building's two most recent evaluations within one scoring system (never across the 2023 change), or just the
// latest when it has only one: { prev, latest, delta }.
export function lastChange(recs, rsn) {
  const own = recs.filter((r) => r.rsn === rsn).sort((a, b) => a.time - b.time);
  if (!own.length) return null;
  const latest = own.at(-1), prev = own.length > 1 ? own.at(-2) : null;
  return { prev, latest, delta: prev ? latest.score - prev.score : null };
}

// One scoring system's evaluations, exclusions, latest-per-building, thresholds and pairs.
function periodModel(all, era) {
  const inEra = all.filter((r) => r.era === era);
  const flagged = inEra.filter((r) => r.flags.some((f) => EXCLUDED_FLAGS.includes(f)));
  const noScore = inEra.filter((r) => r.score == null && !flagged.includes(r));
  const recs = inEra.filter((r) => r.score != null && !flagged.includes(r));
  const latest = latestPerBuilding(recs);
  const sorted = latest.map((r) => r.score).sort(d3.ascending);
  // "Lowest 10% / 25%" cut-offs are citywide and computed on each building's latest score.
  // Ties at the cut-off are included, so the actual share is reported alongside.
  const t10 = Math.floor(d3.quantileSorted(sorted, 0.1));
  const t25 = Math.floor(d3.quantileSorted(sorted, 0.25));
  return {
    era, P: PERIODS[era], recs, latest, t10, t25,
    latestByRsn: new Map(latest.map((r) => [r.rsn, r])),
    pairs: reinspectionPairs(recs),
    excluded: { flagged: flagged.length, noScore: noScore.length },
    dates: d3.extent(recs, (r) => r.date),
    cats: null, // filled in by buildModel
  };
}

// The app's model: both scoring systems, wards and lookups built from the loaded data.
export function buildModel(data) {
  const byPeriod = { cur: periodModel(data.records, 'cur'), pre: periodModel(data.records, 'pre') };
  for (const e of ['cur', 'pre']) byPeriod[e].cats = data.cats[e];
  const wards = d3.rollups(data.records.filter((r) => r.ward), (v) => v[0].wardName, (r) => r.ward)
    .sort((a, b) => d3.ascending(a[0], b[0])).map(([ward, name]) => ({ ward, name }));
  // The newest inspection anywhere in the data: how old a score is gets measured from here, not from today, so the
  // warning means the same thing however long after publication the page is read.
  const refTime = d3.max(data.records, (r) => r.time);
  return { data, byPeriod, wards, wardName: new Map(wards.map((w) => [w.ward, w.name])), refTime };
}

// Which score group a score falls in: lowest 10%, lowest 25% or other.
export const scoreBand = (score, pm) => (score <= pm.t10 ? 'low10' : score <= pm.t25 ? 'low25' : 'other');
// A band in words: the actual scores it covers. ("Lowest 10%" reads as a mistake, because ties make it hold 11%.)
export const bandLabel = (band, pm) => (band === 'low10' ? `Score of ${pm.t10} or below` : band === 'low25' ? `Score of ${pm.t10 + 1}–${pm.t25}` : `Score above ${pm.t25}`);

// ---- per-question summaries -------------------------------------------------

// Each ward's building count and share in the lowest-scoring groups.
export function wardLowShares(latest, pm) {
  return d3.rollups(latest, (v) => ({
    n: v.length,
    low10: v.filter((r) => r.score <= pm.t10).length,
    median: d3.median(v, (r) => r.score),
    name: v[0].wardName,
  }), (r) => r.ward)
    .map(([ward, s]) => ({ ward, ...s, share: s.low10 / s.n }))
    .sort((a, b) => b.share - a.share || d3.ascending(a.ward, b.ward));
}

// Pearson's correlation between two measures, or null with fewer than three points.
export function pearson(pts, x, y) {
  if (pts.length < 3) return null;
  const mx = d3.mean(pts, x), my = d3.mean(pts, y);
  let sxy = 0, sxx = 0, syy = 0;
  for (const p of pts) { const dx = x(p) - mx, dy = y(p) - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

// Building eras for the age chart's box plots: each era's quartiles, median, whisker ends (furthest score within
// 1.5 × the middle half) and the scores beyond them.
export const AGE_ERAS = [
  { key: 'pre1950', label: 'Pre-1950', long: 'Built before 1950', test: (y) => y < 1950 },
  ...[1950, 1960, 1970, 1980, 1990].map((d) => ({ key: `${d}`, label: `${d}s`, long: `Built in the ${d}s`, test: (y) => y >= d && y < d + 10 })),
  { key: '2000', label: '2000+', long: 'Built 2000 or later', test: (y) => y >= 2000 },
];
// Score quartiles and outliers for each building-age era.
export function ageGroups(pts) {
  return AGE_ERAS.map((era) => {
    const v = pts.filter((r) => era.test(r.yearBuilt));
    if (!v.length) return { ...era, n: 0, outliers: [] };
    const s = v.map((r) => r.score).sort(d3.ascending);
    const [q1, median, q3] = [0.25, 0.5, 0.75].map((q) => d3.quantileSorted(s, q));
    const fence = 1.5 * (q3 - q1);
    const inside = s.filter((x) => x >= q1 - fence && x <= q3 + fence);
    return { ...era, n: v.length, q1, median, q3, lo: inside[0], hi: inside.at(-1), outliers: v.filter((r) => r.score < inside[0] || r.score > inside.at(-1)) };
  });
}

// Share of buildings (latest evaluation) where each inspection item was rated poor.
// Denominator = buildings where that item was rated; N/A ("doesn't apply") is excluded.
export function itemProblemRates(latest, pm) {
  return pm.cats.map((col) => {
    let rated = 0, poor = 0;
    for (const r of latest) {
      const v = r.ratings[col];
      if (v == null) continue;
      rated++;
      if (v <= pm.P.poorMax) poor++;
    }
    return { col, label: itemLabel(col), official: LL.prettyCat(col), record: pm.era === 'cur' && isRecordItem(col), rated, poor, share: rated ? poor / rated : 0 };
  }).filter((d) => d.rated > 0);
}

// How many re-inspected buildings went up, down or stayed the same, and by how much.
export function changeSummary(pairs) {
  const n = pairs.length;
  const up = pairs.filter((p) => p.delta > 0).length;
  const down = pairs.filter((p) => p.delta < 0).length;
  return {
    n, up, down, same: n - up - down,
    buildings: new Set(pairs.map((p) => p.rsn)).size,
    median: n ? d3.median(pairs, (p) => p.delta) : null,
    medianDays: n ? d3.median(pairs, (p) => p.days) : null,
  };
}

// One row per building: its single largest increase (or decrease) between consecutive evaluations.
export function biggestMovers(pairs, n) {
  const pick = (better) => {
    const best = new Map();
    for (const p of pairs) {
      if (better(p.delta, 0) <= 0) continue;
      const cur = best.get(p.rsn);
      if (!cur || better(p.delta, cur.delta) > 0 || (p.delta === cur.delta && p.b.time > cur.b.time)) best.set(p.rsn, p);
    }
    return [...best.values()].sort((a, b) => better(a.delta, b.delta) * -1 || d3.ascending(a.b.address, b.b.address)).slice(0, n);
  };
  return { up: pick((a, b) => a - b), down: pick((a, b) => b - a) };
}

// ---- how old a score is --------------------------------------------------------------------------------------
// Buildings are re-inspected about every two years (current system: median gap 2.05 years, 90% within 2.3), so a
// latest score from more than two years before the newest inspection in the data is past its usual re-inspection
// and may not reflect the building today. Measured from M.refTime (see buildModel), never from today's date.
export const STALE_YEARS = 2;
// How old an inspection is relative to the newest in the data, and whether it is stale.
export function inspectionAge(rec, M) {
  if (!rec?.time || !M?.refTime) return { years: null, stale: false };
  const years = Math.max(0, (M.refTime - rec.time) / 864e5 / 365.25);
  return { years, stale: years > STALE_YEARS };
}
// "2.6 years" (one decimal under 10 years)
export const ageText = (years) => `${years < 10 ? years.toFixed(1) : Math.round(years)} years`;
// A note for a stale inspection, or an empty string.
export function staleNote(rec, M) {
  const { years, stale } = inspectionAge(rec, M);
  if (!stale) return '';
  return `Inspected ${ageText(years)} before the newest inspection in the data. Buildings are usually re-inspected about every ${STALE_YEARS} years, so this score may not reflect the building today.`;
}
