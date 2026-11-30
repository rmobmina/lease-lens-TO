// Building X-Ray: the illustrative rooms inside the cutaway notch (see cutaway.js for where they go).
//
// One group per corner, built in corner-local coordinates (x = a along the wing, y = height, z = b across
// it) and placed with a single matrix, so the same scenes serve every corner. Every room is a generic,
// reusable vignette sized to the notch:
//
//   shared   a lobby (tiled floor, mailbox bank) opening onto a corridor: laundry machines and storage
//            lockers where the building has them, unit doors along the back wall, a stair flight with
//            handrails and its own light, ceiling lights
//   systems  a services room: elevator shaft and cab, an air-handling unit with its duct, electrical
//            panels, pipes and a riser
//   grounds  ground-level parking and waste: painted bays with parked cars, wheel stops, a waste room
//            with carts
//
// Nothing here is this building's real layout, and nothing shows damage: the rooms only say "this is the
// kind of space inspectors look at for this category". Each room's floor carries a light tint of the
// category's status; objects that stand for an inspection item (tagged "zone:object", see ITEM_SPOTS)
// take the colour of that item's actual rating. The selected room is outlined, the others dimmed.
//
// Rooms neither cast nor receive shadows: the notch is open on two sides only, and sunlit-but-shadowless
// interiors read like an architectural section drawing instead of a dark hole.

import { SLAB, facadeInNotch, toLocal, toWorld } from './cutaway.js';
import { pointInPoly } from './footprint.js';

// A callout target: the unit cube under `matrix` as its 8 world corners (index bits: x, y, z) and centre.
export function cornersTarget(THREE, matrix) {
  const corners = [];
  for (let i = 0; i < 8; i++) corners.push(new THREE.Vector3(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5).applyMatrix4(matrix));
  const center = corners.reduce((c, p) => c.add(p), new THREE.Vector3()).multiplyScalar(1 / 8);
  return { corners, center };
}

// Footprint-aware: the stack is laid out in a rectangle at the corner, but every part of it is fitted to
// the real outline before it is drawn. Floors are the footprint polygon clipped to each room; walls,
// rails, pipes and ducts are trimmed where an angled, tapered or curved façade cuts across them; compact
// fittings that would stand outside the shell are left out; the selection outline follows the clipped
// floor. So a triangular or curved plan gets a triangular or curved room, not a box poking out.

// applies: the gated amenities this building's records rate (appliesTo in xray-model.js): only those are drawn
export function buildCutaway(THREE, plan, corner, bodies, mat, applies = new Set()) {
  const own = [];
  const keep = (g) => { own.push(g); return g; };
  const unit = keep(new THREE.BoxGeometry(1, 1, 1));
  const cyl = keep(new THREE.CylinderGeometry(0.5, 0.5, 1, 18));
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  const aH = new THREE.Vector3(corner.aHat[0], 0, -corner.aHat[1]);
  const bH = new THREE.Vector3(corner.bHat[0], 0, -corner.bHat[1]);
  group.matrix.makeBasis(aH, new THREE.Vector3(0, 1, 0), bH).setPosition(corner.K[0], 0, -corner.K[1]);

  const { W, D, fh } = plan;
  // the bodies the stack sits in, as corner-local polygons (a, b)
  const solid = bodies.filter((m) => m.base <= plan.yb + 0.5 && m.top >= plan.yt - 0.5);
  const host = solid.length ? solid : bodies;
  const inPlan = (a, b) => { const [x, y] = toWorld(corner, a, b); return host.some((m) => pointInPoly(x, y, m.rings)); };
  const localRings = host.map((m) => { const r = m.rings[0], out = []; for (let i = 0; i < r.length; i += 2) out.push(toLocal(corner, r[i], r[i + 1])); return out; });
  const floorOf = (a0, a1, b0, b1) => localRings.map((r) => clipToRect(r, a0, a1, b0, b1)).filter((p) => p.length >= 3 && Math.abs(polyArea(p)) > 0.05);
  const zf = -corner.mb, z0 = zf + 0.3;            // façade outer face, and its inner face
  const h = fh - SLAB;                              // floor to ceiling
  const items = new Map();                          // "material|zone|geometry" -> transforms
  const put = (name, zone, geo, x, y, z, sx, sy, sz, rot = null) => {
    const k = `${name}|${zone}|${geo}`;
    if (!items.has(k)) items.set(k, []);
    items.get(k).push({ x, y, z, sx, sy, sz, rot });
  };
  const box = (name, zone, x0, x1, y0, y1, za, zb) => put(name, zone, 'box', (x0 + x1) / 2, (y0 + y1) / 2, (za + zb) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(zb - za));
  // cylinders: axis 'x', 'y' or 'z'
  const rod = (name, zone, axis, x, y, z, len, r) => put(name, zone, 'cyl', x, y, z, r * 2, len, r * 2, axis === 'y' ? null : axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]);

  const floors = [];
  const areas = {};                                 // illustrative areas (ITEM_TARGETS kind 'area'), local boxes
  const hint = new Map();                           // spot -> local point its callout ends on (else its main piece)
  // The corridor: a lobby with its mailbox bank at the open end, the amenity bays (laundry machines, storage
  // lockers: only those on record), then unit doors up to the stair. Bays that don't fit in a short corridor
  // go to the ground-level room (a basement-like service floor) instead.
  const BAYS = { laundry: 1.5, lockers: 1.35 };
  const corridorOf = (x0, x1) => {
    const len = x1 - x0;
    const sl = Math.min(4.4, len * 0.42), sx1 = x1 - 0.2, sx0 = sx1 - sl;
    const lob = Math.min(2.8, Math.max(1.6, (sx0 - x0) * 0.42));
    const bays = {};
    let at = x0 + lob + 0.25;
    for (const k of Object.keys(BAYS)) {
      if (!applies.has(k) || at + BAYS[k] > sx0 - 0.6) continue;
      bays[k] = [at, at + BAYS[k]];
      at += BAYS[k] + 0.25;
    }
    return { sl, sx0, sx1, lx: x0 + lob, bays, doorsFrom: at };
  };
  const sh = plan.slots.find((s) => s.zone === 'shared');
  const shX0 = sh ? (sh.x0 ?? -corner.ma) + (sh.x0 == null ? 0.3 : 0.1) : 0;
  const corr = sh ? corridorOf(shX0, sh.x1) : { bays: {} };
  const downstairs = Object.keys(BAYS).filter((k) => applies.has(k) && !corr.bays[k]);                                 // illustrative areas (ITEM_TARGETS kind 'area'), local boxes
  const slots = plan.slots.map((s) => {
    const yf = plan.yb + s.storey * fh;
    const x0 = s.x0 ?? -corner.ma, x1 = s.x1;
    const first = s.x0 == null;
    const lastInStorey = !plan.slots.some((o) => o !== s && o.storey === s.storey && (o.x0 ?? -Infinity) >= x1 - 1e-6);
    shell(s.zone, x0, x1, yf, first, lastInStorey);
    if (s.zone === 'shared') shared(x0 + (first ? 0.3 : 0.1), x1, yf, x0);
    if (s.zone === 'systems') systems(x0 + (first ? 0.3 : 0.1), x1, yf);
    if (s.zone === 'grounds') grounds(x0 + (first ? 0.3 : 0.1), x1, yf);
    return { zone: s.zone, storey: s.storey, x0, x1, yf, h, zf, D };
  });

  // ---- the room box: back wall, end wall or partition, floor finish, skirting ------------------------
  function shell(zone, x0, x1, yf, first, last) {
    // (the corridor draws its own back wall: corridor walls and the stairwell's walls are rated separately)
    if (zone !== 'shared') box('room', zone, x0, x1, yf, yf + h, D, D + 0.24);
    box('roomEnd', zone, x1, x1 + (last ? 0.26 : 0.16), yf, yf + h, zf, D + 0.24);
    floors.push({ zone, yf, polys: floorOf(x0 + (first ? 0.3 : 0), x1, z0, D) });
    box('trim', zone, x0, x1, yf, yf + 0.1, D - 0.025, D);
  }

  // ---- shared spaces: corridor ---------------------------------------------------------------------
  function shared(x0, x1, yf, xw) {
    const { sl, sx0, sx1, lx, bays, doorsFrom } = corridorOf(x0, x1);
    const sw = Math.min(1.25, (D - z0) * 0.32);
    // back wall: the lobby's, the corridor's, then the stairwell's behind the stair, and the stairwell
    // ceiling above it (each rated separately)
    box('room', 'shared:lobbyWall', xw, lx, yf, yf + h, D, D + 0.24);
    box('room', 'shared:hallWall', lx, sx0 - 0.15, yf, yf + h, D, D + 0.24);
    // (the walls' callouts end on bare wall at a height seen through the opening: below the mailboxes, and
    // between two unit doors or past the amenity bays)
    // the lobby: a tiled floor and the mailbox bank on its wall (a grid of small doors)
    // (the lobby floor follows the real outline, like the room floors, so an angled façade never drops it)
    floors.push({ zone: 'shared', spot: 'lobbyFloor', name: 'paving', yf: yf + 0.012, polys: floorOf(x0 + 0.05, lx, z0, D) });
    const mw = Math.min(1.2, lx - x0 - 0.5), m0 = x0 + 0.25;
    hint.set('lobbyWall', [mw > 0.5 ? m0 + mw / 2 : (x0 + lx) / 2, yf + (mw > 0.5 ? 0.45 : h * 0.5), D]);
    if (mw > 0.5) {
      box('panel', 'shared:mail', m0, m0 + mw, yf + 0.85, yf + 1.85, D - 0.3, D);
      for (let r = 1; r < 4; r++) box('equipmentDark', 'shared:mail:part', m0 + 0.04, m0 + mw - 0.04, yf + 0.85 + r * 0.25 - 0.008, yf + 0.85 + r * 0.25 + 0.008, D - 0.31, D - 0.3);
      for (let c = 1; c * 0.3 < mw - 0.1; c++) box('equipmentDark', 'shared:mail:part', m0 + c * 0.3 - 0.008, m0 + c * 0.3 + 0.008, yf + 0.89, yf + 1.81, D - 0.31, D - 0.3);
    }
    if (bays.laundry) laundry(bays.laundry[0], yf);
    if (bays.lockers) lockers(bays.lockers[0], yf);
    box('room', 'shared:stairWall', sx0 - 0.15, x1, yf, yf + h, D, D + 0.24);
    box('room', 'shared:stairWall', sx0 - 0.15, sx1 + 0.2, yf + h - 0.1, yf + h, D - sw - 0.25, D);
    box('room', 'shared:stairWall', sx0 - 0.3, sx0 - 0.15, yf, yf + h, D - sw - 0.25, D);   // the stairwell's end wall
    // the corridor between the façade and the stair: a representative shared area (illustrative)
    const ca = sx0 - 0.5 - (lx + 0.1) >= 1.0 ? lx + 0.1 : x0 + 0.2;
    areas.corridor = { min: [ca, yf, z0 + 0.2], max: [sx0 - 0.5, yf + 0.12, D - 0.25] };
    const n = 14, rise = h / n, run = sl / n;
    for (let i = 0; i < n; i++) box('stair', 'shared:steps', sx0 + i * run, sx0 + (i + 1) * run, yf, yf + (i + 1) * rise, D - sw, D);
    // handrail on the open side: posts and a sloped rail, stopping below the ceiling
    const zr = D - sw - 0.03;
    const railAt = (i) => yf + (i + 1) * rise + 0.9;
    let iMax = 0;
    while (iMax < n - 1 && railAt(iMax + 1) < yf + h - 0.12) iMax++;
    for (let i = 0; i <= iMax; i += 3) box('metal', 'shared:handrail', sx0 + (i + 0.5) * run - 0.025, sx0 + (i + 0.5) * run + 0.025, yf + (i + 1) * rise, railAt(i), zr - 0.025, zr + 0.025);
    const ax = sx0 + 0.5 * run, ay = railAt(0), bx = sx0 + (iMax + 0.5) * run, by = railAt(iMax);
    const rl = Math.hypot(bx - ax, by - ay);
    if (rl > 0.3) put('metal', 'shared:handrail', 'box', (ax + bx) / 2, (ay + by) / 2, zr, rl, 0.05, 0.05, [0, 0, Math.atan2(by - ay, bx - ax)]);
    // wall rail along the back wall over the stair, and the stair's side stringer
    box('trim', 'shared', sx0, sx1, yf, yf + 0.06, D - sw - 0.04, D - sw);
    // a darker runner marks the corridor along the back wall
    box('runner', 'shared:hallFloor', lx + 0.1, sx0 - 0.2, yf + 0.03, yf + 0.04, D - 2.0, D - 0.25);
    // the stairwell's own light, under its ceiling
    box('light', 'shared:stairLight', sx0 + sl * 0.5 - 0.35, sx0 + sl * 0.5 + 0.35, yf + h - 0.15, yf + h - 0.1, D - sw * 0.5 - 0.2, D - sw * 0.5 + 0.2);
    // unit doors on the back wall, clear of the stair
    const doorEnd = sx0 - 0.9;
    const d0 = doorsFrom + 0.6;
    hint.set('hallWall', [Math.min(d0 + 1.5, sx0 - 0.5), yf + h * 0.45, D]);
    const nd = d0 + 0.54 <= doorEnd ? Math.floor((doorEnd - 0.54 - d0) / 3.0) + 1 : 0;
    for (let k = 0; k < nd; k++) {
      const c = d0 + k * 3.0;
      box('unitDoor', 'shared', c - 0.46, c + 0.46, yf, yf + 2.1, D - 0.07, D);
      box('trim', 'shared', c - 0.54, c - 0.46, yf, yf + 2.18, D - 0.1, D);
      box('trim', 'shared', c + 0.46, c + 0.54, yf, yf + 2.18, D - 0.1, D);
      box('trim', 'shared', c - 0.54, c + 0.54, yf + 2.1, yf + 2.18, D - 0.1, D);
      box('metal', 'shared', c + 0.28, c + 0.4, yf + 1.02, yf + 1.06, D - 0.13, D - 0.07);
    }
    for (let x = x0 + 1.6; x < sx0 - 0.8; x += 3.0) box('light', 'shared:lighting', x - 0.55, x + 0.55, yf + h - 0.04, yf + h, D - 1.25, D - 1.05);
  }
  // a washer and a dryer against the back wall, round doors toward the room
  function laundry(a, yf) {
    for (let i = 0; i < 2; i++) {
      const c = a + 0.38 + i * 0.74;
      box('equipment', 'shared:laundry', c - 0.34, c + 0.34, yf, yf + 0.9, D - 0.68, D - 0.03);
      rod('equipmentDark', 'shared:laundry:part', 'z', c, yf + 0.45, D - 0.69, 0.02, 0.2);
      box('equipmentDark', 'shared:laundry:part', c - 0.3, c + 0.3, yf + 0.8, yf + 0.86, D - 0.69, D - 0.68);
    }
  }
  // a bank of three storage lockers, vents near the top
  function lockers(a, yf) {
    for (let i = 0; i < 3; i++) {
      const c = a + 0.225 + i * 0.45;
      box('panel', 'shared:lockers', c - 0.21, c + 0.21, yf, yf + 1.9, D - 0.52, D - 0.02);
      box('equipmentDark', 'shared:lockers:part', c - 0.12, c + 0.12, yf + 1.62, yf + 1.68, D - 0.53, D - 0.52);
      box('equipmentDark', 'shared:lockers:part', c + 0.12, c + 0.16, yf + 0.95, yf + 1.1, D - 0.54, D - 0.52);
    }
  }

  // ---- building systems: services room ------------------------------------------------------------------
  function systems(x0, x1, yf) {
    let a = x0 + 0.3, b = x1 - 0.2;
    // elevator shaft at the far end, open toward the reader so the cab shows
    if (b - a >= 4.4) {
      const s1 = b, s0 = b - 2.3, zs = D - 2.3;
      box('concrete', 'systems', s0 - 0.2, s0, yf, yf + h, zs, D);
      box('concrete', 'systems', s0 - 0.2, s0 + 0.35, yf, yf + h, zs - 0.2, zs);
      box('concrete', 'systems', s1 - 0.35, s1, yf, yf + h, zs - 0.2, zs);
      box('concrete', 'systems', s0 - 0.2, s1, yf + h - 0.45, yf + h, zs - 0.2, zs);
      box('cab', 'systems:elevator', s0 + 0.3, s1 - 0.3, yf + 0.25, yf + 2.45, zs + 0.3, D - 0.25);
      box('equipmentDark', 'systems', s0 + 0.3, s1 - 0.3, yf, yf + 0.04, zs, D);
      for (const x of [s0 + 0.8, s1 - 0.8]) box('metal', 'systems', x - 0.015, x + 0.015, yf + 2.45, yf + h, (zs + D) / 2 - 0.015, (zs + D) / 2 + 0.015);
      for (const x of [s0 + 0.05, s1 - 0.1]) box('metal', 'systems', x, x + 0.05, yf, yf + h, (zs + D) / 2 - 0.06, (zs + D) / 2 + 0.06);
      b = s0 - 0.5;
    }
    // electrical panels against the back wall at the near end
    if (b - a >= 2.4) {
      const n = b - a >= 7 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const c0 = a + i * 0.72;
        box('panel', 'systems:panels', c0, c0 + 0.64, yf, yf + 1.95, D - 0.4, D);
        box('equipmentDark', 'systems:panels:part', c0 + 0.08, c0 + 0.56, yf + 1.62, yf + 1.7, D - 0.42, D - 0.39);
      }
      box('equipmentDark', 'systems', a, a + n * 0.72 - 0.08, yf + 1.95, yf + h, D - 0.25, D - 0.05);   // cable tray riser
      a += n * 0.72 + 0.5;
    }
    // air-handling unit with its fan and a duct up to the ceiling and along it
    if (b - a >= 3.0) {
      const w = Math.min(2.8, b - a - 0.3), c = (a + b) / 2;
      box('concrete', 'systems', c - w / 2 - 0.1, c + w / 2 + 0.1, yf, yf + 0.14, D - 1.75, D - 0.1);
      box('equipment', 'systems:ventilation', c - w / 2, c + w / 2, yf + 0.14, yf + 1.62, D - 1.65, D - 0.2);
      rod('equipmentDark', 'systems:ventilation:part', 'z', c - w * 0.18, yf + 0.88, D - 1.67, 0.04, Math.min(0.5, w * 0.17));
      box('equipmentDark', 'systems', c + w * 0.12, c + w * 0.14, yf + 0.3, yf + 1.46, D - 1.68, D - 1.64);
      box('equipmentDark', 'systems', c + w * 0.34, c + w * 0.36, yf + 0.3, yf + 1.46, D - 1.68, D - 1.64);
      box('duct', 'systems:ventilation', c - 0.35, c + 0.35, yf + 1.62, yf + h - 0.2, D - 1.15, D - 0.65);
      box('duct', 'systems:ventilation', x0 + 0.2, c + 0.35, yf + h - 0.62, yf + h - 0.2, D - 1.15, D - 0.65);
    }
    // two pipes along the back wall and a riser
    for (const [y, r] of [[h - 0.32, 0.07], [h - 0.52, 0.06]]) rod('pipe', 'systems', 'x', (x0 + 0.2 + x1 - 0.2) / 2, yf + y, D - 0.36, x1 - x0 - 0.4, r);
    rod('pipe', 'systems', 'y', x0 + 0.45, yf + h / 2, D - 0.36, h, 0.08);
    for (let x = x0 + 1.2; x < x1 - 1; x += 2.6) box('light', 'systems', x - 0.5, x + 0.5, yf + h - 0.04, yf + h, z0 + 0.8, z0 + 1.0);
  }

  // ---- parking, grounds and waste: ground-level parking and a waste room ---------------------------
  function grounds(x0, x1, yf) {
    const len = x1 - x0;
    const ww = Math.min(3.4, len * 0.36);
    const wx = x1 - ww;
    // waste room: a low wall and carts
    box('roomEnd', 'grounds', wx - 0.15, wx, yf, yf + 1.4, D - 2.6, D);
    const nb = ww >= 2.8 ? 3 : 2;
    for (let i = 0; i < nb; i++) {
      const c = wx + 0.25 + (i + 0.5) * ((ww - 0.45) / nb);
      const bw = Math.min(0.74, (ww - 0.45) / nb - 0.12);
      box(i === nb - 1 ? 'binAlt' : 'bin', 'grounds:waste', c - bw / 2, c + bw / 2, yf + 0.1, yf + 1.12, D - 1.15, D - 0.2);
      box('equipmentDark', 'grounds', c - bw / 2 - 0.03, c + bw / 2 + 0.03, yf + 1.12, yf + 1.18, D - 1.2, D - 0.15);
    }
    // parking bays
    const depth = D - z0 - 0.3;
    const noseIn = depth >= 4.9;
    const bay = noseIn ? 2.7 : 5.8;
    // amenity bays the corridor had no room for: against the back wall at the near end
    let pa = x0 + 0.4;
    for (const k of downstairs) {
      if (pa + BAYS[k] > wx - 0.6) break;
      (k === 'laundry' ? laundry : lockers)(pa, yf);
      pa += BAYS[k] + 0.35;
    }
    const pb = wx - 0.4;
    const nBays = Math.max(0, Math.floor((pb - pa) / bay));
    for (let i = 0; i <= nBays; i++) box('paint', 'grounds:parking', pa + i * bay - 0.05, pa + i * bay + 0.05, yf + 0.03, yf + 0.04, noseIn ? D - 5.0 : D - 2.6, D - 0.2);
    for (let i = 0; i < nBays; i++) {
      const c = pa + (i + 0.5) * bay;
      if (noseIn) box('concrete', 'grounds:parking', c - 0.8, c + 0.8, yf, yf + 0.14, D - 0.6, D - 0.42);
      if (nBays >= 3 && i === nBays - 1) continue;          // leave one bay empty
      car(c, noseIn ? D - 0.75 - 2.2 : D - 1.35, noseIn, yf);
    }
  }
  // A parked car's boxes, nose-in or parallel.
  function car(cx, cz, noseIn, yf) {
    // body length along z when parked nose-in, along x when parallel
    const L = 4.4, Wc = 1.8;
    const bx = noseIn ? Wc : L, bz = noseIn ? L : Wc;
    put('carBody', 'grounds', 'box', cx, yf + 0.6, cz, bx, 0.6, bz);
    const off = 0.3;
    put('carGlass', 'grounds', 'box', cx + (noseIn ? 0 : off), yf + 1.13, cz + (noseIn ? off : 0), noseIn ? Wc - 0.24 : 2.3, 0.46, noseIn ? 2.3 : Wc - 0.24);
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const along = 1.42 * t, side = (Wc / 2 - 0.08) * s;
      rod('tire', 'grounds', noseIn ? 'x' : 'z', cx + (noseIn ? side : along), yf + 0.33, cz + (noseIn ? along : side), 0.24, 0.33);
    }
  }

  // ---- fit to the real footprint ---------------------------------------------------------------------------
  // Long pieces (walls, rails, pipes, ducts, runners) are trimmed to the longest stretch inside the outline;
  // compact pieces are kept only if their whole plan lies inside it.
  const INSET = 0.04;
  const insideRect = (cx, cz, hx, hz) => [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]
    .every(([i, j]) => inPlan(cx + i * Math.max(0, hx - INSET), cz + j * Math.max(0, hz - INSET)));
  // Scale and place a template part inside its room.
  function fit(t) {
    const rz = t.rot?.[2] ?? 0, rx = t.rot?.[0] ?? 0;
    const alongX = Math.abs(Math.abs(rz) - Math.PI / 2) < 1e-6;      // a rod laid along x
    const alongZ = Math.abs(Math.abs(rx) - Math.PI / 2) < 1e-6;      // a rod laid along z
    let hx = (alongX ? t.sy : t.sx) / 2, hz = (alongZ ? t.sy : t.sz) / 2;
    if (rz && !alongX) hx = (t.sx * Math.abs(Math.cos(rz))) / 2;     // a sloped rail
    if (insideRect(t.x, t.z, hx, hz)) return t;
    const long = Math.max(hx, hz), short = Math.min(hx, hz);
    if (rz && !alongX || long < 0.6 || long < short * 3) {
      // compact: leave it out, unless it stands for an item (the lobby floor) and a smaller copy fits
      if (!t.spot || rz) return null;
      for (const k of [0.85, 0.7, 0.55]) if (insideRect(t.x, t.z, hx * k, hz * k)) return { ...t, sx: t.sx * k, sz: t.sz * k };
      return null;
    }
    // trim along the long axis to the longest inside run
    const onX = hx >= hz, c0 = onX ? t.x : t.z, step = 0.1;
    const ok = (u) => (onX ? insideRect(u, t.z, step / 2, hz) : insideRect(t.x, u, hx, step / 2));
    let best = null, run = null;
    for (let u = c0 - long + step / 2; u <= c0 + long; u += step) {
      if (ok(u)) { run = run ? [run[0], u] : [u, u]; if (!best || run[1] - run[0] > best[1] - best[0]) best = [...run]; } else run = null;
    }
    if (!best) return null;
    const lo = Math.max(c0 - long, best[0] - step / 2), hi = Math.min(c0 + long, best[1] + step / 2);
    if (hi - lo < 0.3) return null;
    const n = { ...t };
    if (onX) { n.x = (lo + hi) / 2; if (alongX) n.sy = hi - lo; else n.sx = hi - lo; }
    else { n.z = (lo + hi) / 2; if (alongZ) n.sy = hi - lo; else n.sz = hi - lo; }
    return n;
  }
  for (const [k, list] of items) {
    const spot = k.split('|')[1].split(':')[1];
    const kept = list.map((t) => fit(spot ? { ...t, spot } : t)).filter(Boolean);
    if (kept.length) items.set(k, kept); else items.delete(k);
  }

  // ---- meshes ---------------------------------------------------------------------------------------------
  const pickables = [];
  // floors: the real outline clipped to each room (a thin tint just above the slab)
  for (const f of floors) {
    for (const poly of f.polys) {
      const g = keep(new THREE.ShapeGeometry(new THREE.Shape(poly.map(([a, b]) => new THREE.Vector2(a, -b)))));
      const m = new THREE.Mesh(g, f.spot ? mat(f.name, `${f.zone}:${f.spot}`) : mat('floorTint', f.zone));
      m.rotation.x = -Math.PI / 2;
      m.position.y = f.yf + 0.03;
      m.userData = { zone: f.zone, spot: f.spot ?? null };
      pickables.push(m);
      group.add(m);
    }
  }
  const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
  for (const [k, list] of items) {
    const [name, tag, geo] = k.split('|');
    // "zone:object": an object coloured by its item's rating; "zone:object:part": a detail of it (a washer's
    // door, a mailbox's seams) that keeps its own colour but still picks the object
    const [zone, spot = null] = tag.split(':');
    const m = new THREE.InstancedMesh(geo === 'cyl' ? cyl : unit, mat(name, tag), list.length);
    list.forEach((t, i) => {
      tmpQ.setFromEuler(tmpE.set(...(t.rot ?? [0, 0, 0])));
      m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), tmpQ, new THREE.Vector3(t.sx, t.sy, t.sz)));
    });
    m.instanceMatrix.needsUpdate = true;
    m.userData = { zone, spot };
    m.castShadow = m.receiveShadow = false;
    pickables.push(m);
    group.add(m);
  }

  // outline of each room (shown when it is selected or hovered), and the section lines where the cut
  // meets the real façade
  const frames = {};
  for (const s of slots) {
    s.polys = floorOf(s.x0, s.x1, s.zf, s.D);
    if (!s.polys.length) s.polys = [[[s.x0, s.zf], [s.x1, s.zf], [s.x1, s.D], [s.x0, s.D]]];
    const pos = [];
    for (const p of s.polys) {
      for (let i = 0; i < p.length; i++) {
        const [a0, b0] = p[i], [a1, b1] = p[(i + 1) % p.length];
        if (Math.hypot(a1 - a0, b1 - b0) < 0.02) continue;
        pos.push(a0, s.yf, b0, a1, s.yf, b1, a0, s.yf + s.h, b0, a1, s.yf + s.h, b1);
        if (turn(p, i) > 0.35) pos.push(a0, s.yf, b0, a0, s.yf + s.h, b0);   // verticals at real corners only
      }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const l = new THREE.LineSegments(g, mat('slotEdge', s.zone));
    l.raycast = () => {};
    l.renderOrder = 3;
    group.add(l);
    frames[s.zone] = l;
  }
  const cut = [];
  const segs = facadeInNotch(plan, corner, bodies);
  for (let lv = 0; lv <= plan.levels; lv++) {
    const y = plan.yb + lv * fh + (lv === 0 ? 0.02 : 0);
    for (const [a0, b0, a1, b1] of segs) cut.push(a0, y, b0, a1, y, b1);
  }
  for (const [a0, b0, a1, b1] of segs) {
    for (const [a, b] of [[a0, b0], [a1, b1]]) {
      if (Math.abs(a - W) < 0.06 || Math.abs(b - D) < 0.06) cut.push(a, plan.yb, b, a, plan.yt + SLAB, b);
    }
  }
  const cutGeo = keep(new THREE.BufferGeometry());
  cutGeo.setAttribute('position', new THREE.Float32BufferAttribute(cut, 3));
  const cutLines = new THREE.LineSegments(cutGeo, mat('cutLine'));
  cutLines.raycast = () => {};
  group.add(cutLines);

  // label anchor and framing box of each room, in world coordinates
  group.updateMatrixWorld(true);
  const toW = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(group.matrix);
  // callout targets: each rated object's extent (all its pieces, in the corner's frame) and each area, as
  // world-space oriented boxes (see ITEM_TARGETS)
  const targets = {};
  const ext = new Map();
  const grow = (key, x, y, z) => {
    const e = ext.get(key) ?? { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    [x, y, z].forEach((v, i) => { e.min[i] = Math.min(e.min[i], v); e.max[i] = Math.max(e.max[i], v); });
    ext.set(key, e);
  };
  const tq = new THREE.Quaternion(), te = new THREE.Euler(), tm = new THREE.Matrix4(), tv = new THREE.Vector3();
  const main = new Map();                           // spot -> its largest piece (where its callout lands)
  for (const [k, list] of items) {
    const [, spot, part] = k.split('|')[1].split(':');
    if (!spot) continue;
    for (const t of list) {
      tm.compose(tv.set(t.x, t.y, t.z), tq.setFromEuler(te.set(...(t.rot ?? [0, 0, 0]))), new THREE.Vector3(t.sx, t.sy, t.sz));
      for (let i = 0; i < 8; i++) { const p = new THREE.Vector3(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5).applyMatrix4(tm); grow(spot, p.x, p.y, p.z); }
      const vol = t.sx * t.sy * t.sz;
      if (!part && (!main.has(spot) || vol > main.get(spot).vol)) main.set(spot, { ...t, vol });
    }
    // a run of many like pieces (the stair's steps): the middle one, so the line ends mid-flight
    if (!part && list.length > 6) main.set(spot, { ...list[Math.floor(list.length / 2)], vol: Infinity });
  }
  for (const f of floors) if (f.spot) for (const p of f.polys) for (const [a, b] of p) grow(f.spot, a, f.yf + 0.04, b);
  for (const [k, a] of Object.entries(areas)) if (a.max[0] - a.min[0] > 0.5) ext.set(k, a);
  for (const [k, e] of ext) {
    const c = e.min.map((v, i) => (v + e.max[i]) / 2), sz = e.max.map((v, i) => Math.max(0.05, v - e.min[i]) + 0.08);
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...c), new THREE.Quaternion(), new THREE.Vector3(...sz));
    // the callout lands ON the object: a flat target (an area, the painted bays) at its middle, on top;
    // otherwise the face of its largest piece toward the open side of the room (the reader), or the middle
    // of a sloped piece (the handrail)
    const p = main.get(k);
    const at = hint.get(k) ?? (e.max[1] - e.min[1] < 0.3 || !p ? [c[0], e.max[1], c[2]] : p.rot ? [p.x, p.y, p.z] : [p.x, p.y, p.z - p.sz / 2]);
    targets[k] = { ...cornersTarget(THREE, group.matrix.clone().multiply(local)), anchor: toW(...at), room: true };
  }
  for (const s of slots) {
    // the label sits near the open front of the room, or at the floor's centre where the façade cuts in
    const mid = (s.x0 + s.x1) / 2;
    const [ca, cb] = centroid(s.polys.reduce((a, p) => (Math.abs(polyArea(p)) > Math.abs(polyArea(a)) ? p : a)));
    const front = inPlan(mid, s.zf + 0.6) ? [mid, s.zf + 0.6] : [ca, cb];
    s.anchor = toW(front[0], s.yf + s.h * 0.62, front[1]);
    s.box = new THREE.Box3();
    for (const p of s.polys) for (const [a, b] of p) for (const y of [s.yf, s.yf + s.h]) s.box.expandByPoint(toW(a, y, b));
  }
  const stack = new THREE.Box3();
  for (const s of slots) stack.union(s.box);
  // outward viewing direction for this corner: across the long open face, a little from the end
  const out = aH.clone().multiplyScalar(-0.45).add(bH.clone().multiplyScalar(-1)).normalize();

  return {
    group, slots, frames, pickables, stack, out, cutLines, key: corner.key, targets,
    dispose() { own.forEach((g) => g.dispose()); group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); },
  };
}

// Sutherland–Hodgman: a (possibly concave) ring clipped to an axis-aligned rectangle.
function clipToRect(ring, a0, a1, b0, b1) {
  let out = ring;
  for (const [inside, cross] of [
    [(p) => p[0] >= a0, (p, q) => [a0, p[1] + ((q[1] - p[1]) * (a0 - p[0])) / (q[0] - p[0])]],
    [(p) => p[0] <= a1, (p, q) => [a1, p[1] + ((q[1] - p[1]) * (a1 - p[0])) / (q[0] - p[0])]],
    [(p) => p[1] >= b0, (p, q) => [p[0] + ((q[0] - p[0]) * (b0 - p[1])) / (q[1] - p[1]), b0]],
    [(p) => p[1] <= b1, (p, q) => [p[0] + ((q[0] - p[0]) * (b1 - p[1])) / (q[1] - p[1]), b1]],
  ]) {
    const src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const p = src[i], q = src[(i + 1) % src.length];
      const pi = inside(p), qi = inside(q);
      if (pi) out.push(p);
      if (pi !== qi) out.push(cross(p, q));
    }
    if (!out.length) return out;
  }
  return out;
}
// The signed area of a polygon.
function polyArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; a += x0 * y1 - x1 * y0; }
  return a / 2;
}
// The centroid of a polygon.
function centroid(p) {
  let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length], c = x0 * y1 - x1 * y0;
    A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
  }
  return Math.abs(A) < 1e-9 ? p[0] : [cx / (3 * A), cy / (3 * A)];
}
// turning angle at vertex i (radians)
function turn(p, i) {
  const a = p[(i - 1 + p.length) % p.length], b = p[i], c = p[(i + 1) % p.length];
  const d1 = Math.atan2(b[1] - a[1], b[0] - a[0]), d2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
  let d = Math.abs(d2 - d1);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return d;
}

export const _test = { clipToRect, polyArea };
