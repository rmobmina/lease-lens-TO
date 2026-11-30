// Building X-Ray: data transformations only (no DOM, no Three.js, no globals).
// Runs in the browser and in Node (tests/xray-model.test.mjs), so it must not use d3 or LL.
//
// What the data says (checked against both CSVs; see docs/building-xray.md):
//   - One CSV row = one evaluation (one building, one date). Buildings are matched by RSN.
//   - 2023 – now: 50 items rated 0–3 (3 = top mark) or "N/A". Poor = 0 or 1.
//   - 2017 – 2023: 20 items rated 1–5 (5 = top mark), "N/A" or blank. Poor = 1 or 2.
//     Both cut-offs come from PERIODS in model.js and match the "Common problems" view.
//   - N/A means the item doesn't apply / wasn't assessed. Blank means nothing was recorded.
//     Neither is ever counted as a pass or as a problem.
//   - There are NO heating or plumbing items in either file, so the X-Ray has none.
//
// The five zones are DATA CATEGORIES drawn on a generic building. A coloured zone says
// "inspectors rated items in this category poorly", never "this part of the building is damaged".

import { PERIODS, EXCLUDED_FLAGS, itemLabel } from './model.js';

// Every item column of each file is assigned to exactly one zone (checked by the tests).
// Order of zones = bottom of the model to the top, except the façade (exterior) which wraps it.
export const XRAY_ZONES = [
  {
    key: 'grounds', label: 'Parking, grounds and waste', short: 'Grounds',
    place: 'An illustrative parking level under the building and a waste enclosure beside it',
    note: 'Parking, the yard, walkways, fencing, drainage and garbage areas.',
    items: {
      cur: ['PARKING AREAS', 'ABANDONED EQUIP./DERELICT VEH.', 'EXTERIOR GROUNDS', 'EXTERIOR WALKWAYS', 'FENCING', 'RETAINING WALLS',
        'CATCH BASINS / STORM DRAINAGE', 'ACCESSORY BUILDINGS', 'CLOTHING DROP BOXES',
        'EXT. RECEPTACLE STORAGE AREA', 'INT. RECEPTACLE STORAGE AREA', 'GARBAGE/COMPACTOR ROOM', 'CHUTE ROOMS - MAINTENANCE'],
      pre: ['PARKING_AREA', 'EXTERIOR_GROUNDS', 'EXTERIOR_WALKWAYS', 'GARBAGE_BIN_STORAGE_AREA', 'GARBAGE_CHUTE_ROOMS'],
    },
  },
  {
    key: 'records', label: 'Safety and records', short: 'Records',
    place: 'A row of record tiles beside the building: an abstract layer, since paperwork has no physical location',
    note: 'Logs, plans and postings the landlord must keep, plus property numbering and emergency contact signs.',
    items: {
      cur: ['EMERGENCY CONTACT SIGN', 'TENANT NOTIFICATION BOARD', 'NUMBERING OF PROPERTY', 'ELECTRICAL SAFETY PLAN', 'VITAL SERVICE PLAN',
        'STATE OF GOOD REPAIR PLAN', 'MAINTENANCE LOG', 'CLEANING LOG', 'PEST CONTROL LOG', 'TENANT SERVICE REQUEST LOG'],
      pre: [], // the 2017 – 2023 system had no record or plan items
    },
  },
  {
    key: 'shared', label: 'Shared spaces', short: 'Shared',
    place: 'Floor plates in the real footprint, with an illustrative corridor and stair',
    note: 'Lobby, hallways, stairwells, handrails, laundry, storage, amenities, cleanliness, pests and graffiti.',
    items: {
      cur: ['LOBBY - WALLS AND CEILING', 'LOBBY FLOORS', 'MAIL RECEPTACLES', 'INT. HALLWAY - WALLS / CEILING', 'INTERIOR HALLWAY FLOORS',
        'STAIRWELL - WALLS AND CEILING', 'STAIRWELL - LANDING AND STEPS', 'INT. HANDRAIL / GUARD - SAFETY', 'INT. HANDRAIL / GUARD - MAINT.',
        'LAUNDRY ROOM', 'STORAGE AREAS/LOCKERS MAINT.', 'POOLS', 'OTHER AMENITIES', 'BUILDING CLEANLINESS', 'COMMON AREA PESTS', 'GRAFFITI'],
      pre: ['ENTRANCE_LOBBY', 'INTERIOR_WALL_CEILING_FLOOR', 'STAIRWELLS', 'INTERNAL_GUARDS_HANDRAILS', 'LAUNDRY_ROOMS',
        'STORAGE_AREAS_LOCKERS', 'OTHER_FACILITIES', 'GRAFFITI'],
    },
  },
  {
    key: 'systems', label: 'Building systems', short: 'Systems',
    place: 'An illustrative elevator core, risers and rooftop mechanical plant',
    note: 'Elevators, lighting, ventilation, electrical services and the intercom. The data has no heating or plumbing items.',
    items: {
      cur: ['ELEVATOR MAINTENANCE', 'ELEVATOR COSMETICS', 'INT. LOBBY / HALLWAY LIGHTING', 'STAIRWELL LIGHTING', 'COMMON AREA VENTILATION',
        'ELECTRICAL SERVICES / OUTLETS', 'INTERCOM'],
      pre: ['ELEVATORS', 'INTERIOR_LIGHTING_LEVELS', 'SECURITY'],
    },
  },
  {
    key: 'exterior', label: 'Exterior envelope', short: 'Exterior',
    place: 'The building’s outer walls and roof (real massing where available)',
    note: 'The building’s outside walls, windows, entrance doors and balcony guards.',
    items: {
      cur: ['BUILDING EXTERIOR', 'WINDOWS', 'EXTERIOR DOORS', 'BALCONY GUARDS'],
      pre: ['EXTERIOR_CLADDING', 'ENTRANCE_DOORS_WINDOWS', 'WATER_PEN_EXT_BLDG_ELEMENTS', 'BALCONY_GUARDS'],
    },
  },
];
export const ZONE_KEYS = XRAY_ZONES.map((z) => z.key);

// Rated objects in the model: the inspection items that have a matching object in the illustrative
// rooms or on the façade. The object itself takes the colour of its item's actual rating (the lowest,
// when one object stands for several items); nothing is drawn damaged and nothing says where in the
// real building a problem is. Building-wide conditions (cleanliness, pests, graffiti) and the records have
// no object; amenities (pool, laundry, lockers, fence…) are drawn only where the building's records rate
// them (appliesTo). One item can colour more than one object (2017 – 2023 rated entrance doors and windows
// together; its entrance lobby item colours the lobby's walls and floor).
export const ITEM_SPOTS = {
  steps: { zone: 'shared', label: 'Stair', cur: ['STAIRWELL - LANDING AND STEPS'], pre: ['STAIRWELLS'] },
  stairWall: { zone: 'shared', label: 'Stairwell walls and ceiling', cur: ['STAIRWELL - WALLS AND CEILING'], pre: [] },
  stairLight: { zone: 'shared', label: 'Stairwell light', cur: ['STAIRWELL LIGHTING'], pre: [] },
  handrail: { zone: 'shared', label: 'Handrail', cur: ['INT. HANDRAIL / GUARD - SAFETY', 'INT. HANDRAIL / GUARD - MAINT.'], pre: ['INTERNAL_GUARDS_HANDRAILS'] },
  hallWall: { zone: 'shared', label: 'Corridor walls', cur: ['INT. HALLWAY - WALLS / CEILING'], pre: ['INTERIOR_WALL_CEILING_FLOOR'] },
  hallFloor: { zone: 'shared', label: 'Corridor floor', cur: ['INTERIOR HALLWAY FLOORS'], pre: ['INTERIOR_WALL_CEILING_FLOOR'] },
  lobbyWall: { zone: 'shared', label: 'Lobby walls', cur: ['LOBBY - WALLS AND CEILING'], pre: ['ENTRANCE_LOBBY'] },
  lobbyFloor: { zone: 'shared', label: 'Lobby floor', cur: ['LOBBY FLOORS'], pre: ['ENTRANCE_LOBBY'] },
  mail: { zone: 'shared', label: 'Mailbox bank', cur: ['MAIL RECEPTACLES'], pre: [] },
  laundry: { zone: 'shared', label: 'Laundry machines', cur: ['LAUNDRY ROOM'], pre: ['LAUNDRY_ROOMS'] },
  lockers: { zone: 'shared', label: 'Storage lockers', cur: ['STORAGE AREAS/LOCKERS MAINT.'], pre: ['STORAGE_AREAS_LOCKERS'] },
  lighting: { zone: 'shared', label: 'Corridor ceiling lights', cur: ['INT. LOBBY / HALLWAY LIGHTING'], pre: ['INTERIOR_LIGHTING_LEVELS'] },
  elevator: { zone: 'systems', label: 'Elevator', cur: ['ELEVATOR MAINTENANCE', 'ELEVATOR COSMETICS'], pre: ['ELEVATORS'] },
  panels: { zone: 'systems', label: 'Electrical panels', cur: ['ELECTRICAL SERVICES / OUTLETS'], pre: [] },
  ventilation: { zone: 'systems', label: 'Air-handling unit', cur: ['COMMON AREA VENTILATION'], pre: [] },
  parking: { zone: 'grounds', label: 'Parking bays', cur: ['PARKING AREAS', 'ABANDONED EQUIP./DERELICT VEH.'], pre: ['PARKING_AREA'] },
  waste: { zone: 'grounds', label: 'Waste carts', cur: ['GARBAGE/COMPACTOR ROOM', 'INT. RECEPTACLE STORAGE AREA', 'CHUTE ROOMS - MAINTENANCE'], pre: ['GARBAGE_BIN_STORAGE_AREA', 'GARBAGE_CHUTE_ROOMS'] },
  extWaste: { zone: 'grounds', label: 'Outdoor waste enclosure', cur: ['EXT. RECEPTACLE STORAGE AREA'], pre: [] },
  pool: { zone: 'grounds', label: 'Pool', cur: ['POOLS'], pre: [] },
  amenity: { zone: 'grounds', label: 'Amenity patio', cur: ['OTHER AMENITIES'], pre: ['OTHER_FACILITIES'] },
  fence: { zone: 'grounds', label: 'Fence', cur: ['FENCING'], pre: [] },
  retaining: { zone: 'grounds', label: 'Retaining wall', cur: ['RETAINING WALLS'], pre: [] },
  drains: { zone: 'grounds', label: 'Catch basin', cur: ['CATCH BASINS / STORM DRAINAGE'], pre: [] },
  shed: { zone: 'grounds', label: 'Accessory building', cur: ['ACCESSORY BUILDINGS'], pre: [] },
  dropBox: { zone: 'grounds', label: 'Clothing drop box', cur: ['CLOTHING DROP BOXES'], pre: [] },
  walls: { zone: 'exterior', label: 'Outside walls', cur: ['BUILDING EXTERIOR'], pre: ['EXTERIOR_CLADDING', 'WATER_PEN_EXT_BLDG_ELEMENTS'] },
  windows: { zone: 'exterior', label: 'Windows', cur: ['WINDOWS'], pre: ['ENTRANCE_DOORS_WINDOWS'] },
  doors: { zone: 'exterior', label: 'Exterior doors', cur: ['EXTERIOR DOORS'], pre: ['ENTRANCE_DOORS_WINDOWS'] },
  intercom: { zone: 'exterior', label: 'Intercom panel', cur: ['INTERCOM'], pre: ['SECURITY'] },
  guards: { zone: 'exterior', label: 'Balcony guards', cur: ['BALCONY GUARDS'], pre: ['BALCONY_GUARDS'] },
};
// the objects an item colours
export const spotsOf = (col) => Object.keys(ITEM_SPOTS).filter((k) => ITEM_SPOTS[k].cur.includes(col) || ITEM_SPOTS[k].pre.includes(col));

// Where a finding's callout points. Every item of the four physical categories has exactly ONE target
// (checked against every column of both files by the tests); record items point at their own tile on the
// inspection sheet ('tile').
//   kind 'object'  a modelled object of the kind the item names (the stair, the mailbox bank, the pool…)
//   kind 'area'    the data names no place more precise than "somewhere in the building's shared areas"
//                  or "the grounds", so the callout points at a representative area
//   illustrative   where the object stands is the model's choice: the data says what was rated, never where
//   gated          an amenity many buildings don't have: drawn only when this building's records rate it
//                  (appliesTo)
//   fallback       where the callout points when the object isn't drawn (not on record, no open ground on
//                  a crowded site, or no room for it in a small corridor); the callout says so
// A target may sit outside its item's category (the intercom is at the entrance doors).
const T = (kind, label, cur, pre = [], more = {}) => ({ kind, label, cur, pre, illustrative: true, ...more });
export const ITEM_TARGETS = {
  steps: T('object', 'Stair', ['STAIRWELL - LANDING AND STEPS'], ['STAIRWELLS']),
  stairWall: T('object', 'Stairwell walls and ceiling', ['STAIRWELL - WALLS AND CEILING']),
  stairLight: T('object', 'Stairwell light', ['STAIRWELL LIGHTING'], [], { fallback: 'corridor' }),
  handrail: T('object', 'Handrail', ['INT. HANDRAIL / GUARD - SAFETY', 'INT. HANDRAIL / GUARD - MAINT.'], ['INTERNAL_GUARDS_HANDRAILS']),
  hallWall: T('object', 'Corridor walls', ['INT. HALLWAY - WALLS / CEILING'], ['INTERIOR_WALL_CEILING_FLOOR']),
  hallFloor: T('object', 'Corridor floor', ['INTERIOR HALLWAY FLOORS']),
  lobbyWall: T('object', 'Lobby walls', ['LOBBY - WALLS AND CEILING'], ['ENTRANCE_LOBBY'], { fallback: 'corridor' }),
  lobbyFloor: T('object', 'Lobby floor', ['LOBBY FLOORS'], [], { fallback: 'corridor' }),
  mail: T('object', 'Mailbox bank', ['MAIL RECEPTACLES'], [], { fallback: 'corridor' }),
  laundry: T('object', 'Laundry machines', ['LAUNDRY ROOM'], ['LAUNDRY_ROOMS'], { gated: true, fallback: 'corridor' }),
  lockers: T('object', 'Storage lockers', ['STORAGE AREAS/LOCKERS MAINT.'], ['STORAGE_AREAS_LOCKERS'], { gated: true, fallback: 'corridor' }),
  corridor: T('area', 'A representative shared area', ['BUILDING CLEANLINESS', 'COMMON AREA PESTS', 'GRAFFITI'], ['GRAFFITI']),
  lighting: T('object', 'Corridor ceiling lights', ['INT. LOBBY / HALLWAY LIGHTING'], ['INTERIOR_LIGHTING_LEVELS']),
  elevator: T('object', 'Elevator', ['ELEVATOR MAINTENANCE', 'ELEVATOR COSMETICS'], ['ELEVATORS']),
  panels: T('object', 'Electrical panels', ['ELECTRICAL SERVICES / OUTLETS']),
  ventilation: T('object', 'Air-handling unit', ['COMMON AREA VENTILATION']),
  parking: T('object', 'Parking bays', ['PARKING AREAS', 'ABANDONED EQUIP./DERELICT VEH.'], ['PARKING_AREA']),
  waste: T('object', 'Indoor waste room', ['GARBAGE/COMPACTOR ROOM', 'INT. RECEPTACLE STORAGE AREA', 'CHUTE ROOMS - MAINTENANCE'], ['GARBAGE_BIN_STORAGE_AREA', 'GARBAGE_CHUTE_ROOMS']),
  extWaste: T('object', 'Outdoor waste enclosure', ['EXT. RECEPTACLE STORAGE AREA']),
  walkway: T('object', 'Entrance walkway', ['EXTERIOR WALKWAYS'], ['EXTERIOR_WALKWAYS']),
  yard: T('area', 'The grounds outside the building', ['EXTERIOR GROUNDS'], ['EXTERIOR_GROUNDS']),
  pool: T('object', 'Pool', ['POOLS'], [], { gated: true, fallback: 'yard' }),
  amenity: T('area', 'An amenity area', ['OTHER AMENITIES'], ['OTHER_FACILITIES'], { gated: true, fallback: 'corridor' }),
  fence: T('object', 'Fence', ['FENCING'], [], { gated: true, fallback: 'yard' }),
  retaining: T('object', 'Retaining wall', ['RETAINING WALLS'], [], { gated: true, fallback: 'yard' }),
  drains: T('object', 'Catch basin', ['CATCH BASINS / STORM DRAINAGE'], [], { gated: true, fallback: 'yard' }),
  shed: T('object', 'Accessory building', ['ACCESSORY BUILDINGS'], [], { gated: true, fallback: 'yard' }),
  dropBox: T('object', 'Clothing drop box', ['CLOTHING DROP BOXES'], [], { gated: true, fallback: 'yard' }),
  walls: T('object', 'Outside walls', ['BUILDING EXTERIOR'], ['EXTERIOR_CLADDING', 'WATER_PEN_EXT_BLDG_ELEMENTS'], { illustrative: false }),
  windows: T('object', 'Windows', ['WINDOWS'], ['ENTRANCE_DOORS_WINDOWS'], { illustrative: false }),
  doors: T('object', 'Entrance doors', ['EXTERIOR DOORS'], [], { fallback: 'walls' }),
  intercom: T('object', 'Intercom panel', ['INTERCOM'], ['SECURITY'], { fallback: 'doors' }),
  guards: T('object', 'Balcony guards', ['BALCONY GUARDS'], ['BALCONY_GUARDS'], { illustrative: false, fallback: 'walls' }),
};
const TARGET_OF = new Map();
for (const [key, t] of Object.entries(ITEM_TARGETS)) for (const col of [...t.cur, ...t.pre]) TARGET_OF.set(col, key);
for (const z of XRAY_ZONES) if (z.key === 'records') for (const col of [...z.items.cur, ...z.items.pre]) TARGET_OF.set(col, 'tile');
// the target an item's callout points at ('tile' for a record item), or null for an unknown column
export const targetOf = (col) => TARGET_OF.get(col) ?? null;
// True when an item's target is an area (corridor, yard or amenity) rather than an object.
export const isAreaTarget = (key) => ITEM_TARGETS[key]?.kind === 'area';
// the category an item is listed under (an object can stand in another category's room)
const ZONE_OF = new Map(XRAY_ZONES.flatMap((z) => [...z.items.cur, ...z.items.pre].map((c) => [c, z.key])));
// The category an item is listed under.
export const zoneOfItem = (col) => ZONE_OF.get(col) ?? null;

// The gated targets (amenities) this building has on record: an item of the target was given a rating in
// any of its evaluations (N/A or blank everywhere = not on record). `evals`: records with .ratings.
export function appliesTo(evals) {
  const out = new Set();
  for (const [key, t] of Object.entries(ITEM_TARGETS)) {
    if (!t.gated) continue;
    if (evals.some((r) => [...t.cur, ...t.pre].some((c) => r.ratings?.[c] != null))) out.add(key);
  }
  return out;
}

// Coverage of a set of item columns (every column of the files): what each points at, and the ones with no
// target. Used by the tests to catch a column added to the data without a place on the model.
export function targetCoverage(cols) {
  const byTarget = {}, missing = [];
  for (const c of new Set(cols)) {
    const t = targetOf(c);
    if (!t) { missing.push(c); continue; }
    (byTarget[t] ??= []).push(c);
  }
  return { byTarget, missing, items: new Set(cols).size };
}

// One finding for the model, built from the same profile item (and so the same rating) as its row in the
// panel. Its colour class comes from ITS OWN rating, never from its category's status: a rating of 0 is a
// rating ('p0'); an item with none (N/A or blank) is "Not evaluated" ('na').
export function findingOf(i, zone, S) {
  const target = targetOf(i.col), rated = i.status === 'rated' && i.rating != null;
  return {
    col: i.col, label: itemLabel(i.col), num: rated ? i.rating : null, max: S.max, poor: !!i.poor, zone, target, area: isAreaTarget(target),
    illustrative: !!ITEM_TARGETS[target]?.illustrative, fallback: ITEM_TARGETS[target]?.fallback ?? null,
    cls: rated ? ratingClass(i.rating, S) : 'na',
    text: rated ? `Rated ${i.rating} of ${S.max}` : i.status === 'na' ? 'Not applicable' : 'Not recorded',
  };
}
// The order categories are listed in, on every screen: the façade, the rooms top to bottom, then the records.
export const ZONE_ORDER = ['exterior', 'shared', 'systems', 'grounds', 'records'];
export const zoneByKey = new Map(XRAY_ZONES.map((z) => [z.key, z]));

// Zone status. "Concentrated" needs BOTH conditions, because the exterior zone has only four
// items: on a proportion alone, a single low mark (1 of 4 = 25%) would already look severe.
export const CONCENTRATED = { minPoor: 2, minShare: 0.25 };
export const STATUS = {
  none: { key: 'none', label: 'Not evaluated', long: 'No applicable items were rated in this inspection' },
  ok: { key: 'ok', label: 'No poor ratings', long: 'Every applicable item was rated above the poor range' },
  some: { key: 'some', label: 'Some poor ratings', long: 'At least one applicable item was rated poorly' },
  high: { key: 'high', label: 'Concentrated poor ratings', long: `${CONCENTRATED.minPoor}+ items and at least ${CONCENTRATED.minShare * 100}% of applicable items rated poorly` },
};

// A category's status from its applicable and poor-rated items.
export function zoneStatus(applicable, poor) {
  if (!applicable) return 'none';
  if (!poor) return 'ok';
  return poor >= CONCENTRATED.minPoor && poor / applicable >= CONCENTRATED.minShare ? 'high' : 'some';
}

// Scale of each scoring system. poorMax comes from the dashboard's PERIODS so the
// definition of "poor" can never drift between views.
export function scaleFor(era) {
  return era === 'cur' ? { min: 0, max: 3, poorMax: PERIODS.cur.poorMax, text: PERIODS.cur.poorText }
    : { min: 1, max: 5, poorMax: PERIODS.pre.poorMax, text: PERIODS.pre.poorText };
}

// Colour class shared by both systems: lowest mark, other poor mark, below the top mark, top mark.
export const ratingClass = (v, S) => (v == null ? 'na' : v <= S.poorMax ? (v === S.min ? 'p0' : 'p1') : v === S.max ? 'p3' : 'p2');

// Items in a file that the zone table doesn't cover (a future column), and table items
// the file doesn't have. Both should be empty for the published files.
export function mappingGaps(cats, era) {
  const mapped = XRAY_ZONES.flatMap((z) => z.items[era]);
  return { unmapped: cats.filter((c) => !mapped.includes(c)), missing: mapped.filter((c) => !cats.includes(c)) };
}

// One evaluation laid out by zone. `cats` = the item columns of that record's file.
export function zoneProfile(rec, cats) {
  const S = scaleFor(rec.era);
  const naSet = new Set(rec.naCats ?? []);
  const zones = XRAY_ZONES.map((z) => {
    const items = z.items[rec.era].filter((col) => cats.includes(col)).map((col) => {
      const v = rec.ratings[col];
      const status = v != null ? 'rated' : naSet.has(col) ? 'na' : 'blank';
      return { col, rating: v ?? null, status, poor: v != null && v <= S.poorMax };
    });
    const rated = items.filter((i) => i.status === 'rated');
    const poor = rated.filter((i) => i.poor).length;
    return {
      key: z.key, label: z.label, items,
      applicable: rated.length, poor,
      share: rated.length ? poor / rated.length : null,
      na: items.filter((i) => i.status === 'na').length,
      blank: items.filter((i) => i.status === 'blank').length,
      status: zoneStatus(rated.length, poor),
    };
  });
  const { unmapped } = mappingGaps(cats, rec.era);
  return {
    rec, era: rec.era, scale: S, zones,
    applicable: zones.reduce((n, z) => n + z.applicable, 0),
    poor: zones.reduce((n, z) => n + z.poor, 0),
    unmapped, // shown on the page if ever non-empty, never dropped silently
  };
}

// Every usable evaluation of one building, oldest first, across both scoring systems.
// "Usable" = the same rule as the rest of the dashboard: not flagged, has a score and a date.
export function buildingEvaluations(records) {
  return records
    .filter((r) => r.score != null && r.time != null && !r.flags.some((f) => EXCLUDED_FLAGS.includes(f)))
    .sort((a, b) => a.time - b.time || (a.uid < b.uid ? -1 : 1));
}

// Timeline points. Change is measured only against the previous evaluation in the SAME
// scoring system; the first evaluation in each system has no change (null), never 0.
export function timelinePoints(evals) {
  const lastIn = {};
  return evals.map((r) => {
    const prev = lastIn[r.era] ?? null;
    lastIn[r.era] = r;
    return { rec: r, era: r.era, prev, delta: prev ? r.score - prev.score : null };
  });
}

// Lines are drawn only between consecutive evaluations of the same system.
export function timelineSegments(points) {
  const out = [];
  for (const era of ['pre', 'cur']) {
    const p = points.filter((d) => d.era === era);
    if (p.length >= 2) out.push({ era, points: p });
  }
  return out;
}

// The trend of a building's scores in one system: none, one, or a direction and size of change.
export function trendSummary(points, era) {
  const p = points.filter((d) => d.era === era);
  if (!p.length) return { kind: 'empty', n: 0 };
  if (p.length === 1) return { kind: 'single', n: 1, latest: p[0] };
  const latest = p.at(-1);
  return { kind: latest.delta > 0 ? 'up' : latest.delta < 0 ? 'down' : 'same', n: p.length, latest, first: p[0], total: latest.rec.score - p[0].rec.score };
}

// How different two profiles are, zone by zone (same scoring system only).
// Returns zones sorted by the absolute gap in poor-rated share, largest first.
export function zoneDifferences(pa, pb) {
  if (pa.era !== pb.era) throw new Error('Profiles from different scoring systems cannot be compared');
  return pa.zones.map((za, i) => {
    const zb = pb.zones[i];
    const comparable = za.share != null && zb.share != null;
    return { key: za.key, label: za.label, a: za, b: zb, comparable, gap: comparable ? zb.share - za.share : null };
  }).sort((x, y) => (y.comparable - x.comparable) || Math.abs(y.gap ?? 0) - Math.abs(x.gap ?? 0) || ZONE_KEYS.indexOf(x.key) - ZONE_KEYS.indexOf(y.key));
}

// Sum of absolute share gaps over zones both buildings had rated. Used only to order matches.
export function profileDistance(pa, pb) {
  return zoneDifferences(pa, pb).reduce((s, d) => s + (d.comparable ? Math.abs(d.gap) : 0), 0);
}

// Same score, different story: buildings to compare with `rec`.
// 1. Only the same scoring system (pool must already be one period's latest evaluations).
// 2. Identical overall score first; if none, the smallest tolerance in `tolerances` with a match.
// 3. The selected building itself is excluded.
// 4. Ordered by how different their zone profile is (most different first), then RSN, so the
//    order is the same for every reader.
export const MATCH_TOLERANCES = [0, 1, 2];
// Buildings with the same score whose categories differ most, trying looser tolerances in turn.
export function findMatches(rec, pool, cats, tolerances = MATCH_TOLERANCES) {
  const base = zoneProfile(rec, cats);
  for (const tol of tolerances) {
    const cands = pool.filter((r) => r.rsn !== rec.rsn && r.era === rec.era && Math.abs(r.score - rec.score) <= tol);
    if (!cands.length) continue;
    const matches = cands.map((r) => {
      const profile = zoneProfile(r, cats);
      return { rec: r, profile, distance: profileDistance(base, profile), scoreGap: r.score - rec.score };
    }).sort((a, b) => Math.abs(a.scoreGap) - Math.abs(b.scoreGap) || b.distance - a.distance || (a.rec.rsn < b.rec.rsn ? -1 : 1));
    return { tolerance: tol, base, matches };
  }
  return { tolerance: null, base, matches: [] };
}
