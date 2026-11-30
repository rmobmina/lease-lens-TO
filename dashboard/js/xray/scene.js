// Building X-Ray: Three.js scene. Lazy-loaded by sections/xray.js when the view opens.
//
// Three views share one model:
//   exterior  the sourced massing with its illustrative façade pattern, nothing cut
//   cutaway   one corner of the building is opened (a box-shaped notch a few storeys high, cutaway.js) to
//             show a short stack of illustrative rooms; the rest of the massing stays solid. While the
//             reader orbits, the opening moves to the street corner facing them.
//   focus     one inspection category: its room is outlined, the others are dimmed (not
//             hidden), and the camera frames it. The exterior closes the cutaway and outlines the
//             façade; records frame the inspection sheet beside the building.
//
// The cut is a set of six clipping planes intersected (clipIntersection), applied to the façade, roof
// and silhouette materials only: slabs, rooms, the site and the context are never clipped. Opening and
// closing sweep the cut in from the façade (~600 ms, instant with reduced motion).
//
// Rendering is on demand: frames are drawn only for input, a transition, damping or a highlight fade.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { buildBuilding, buildRecordSheet } from './building.js';
import { cornersTarget } from './rooms.js';
import { createBoardView } from './board-view.js';
import { createMaterials } from './materials.js';
import { createAnnotations } from './annotations.js';
import { fitView, pushOutside } from './framing.js';
import { facingCorner, SCENES } from './cutaway.js';

const FOV = 30;
const OPEN_MS = 620, CLOSE_MS = 260;
const ZONES = ['exterior', 'systems', 'shared', 'records', 'grounds'];
const ROOF = ['roof', 'roofEdge', 'parapet', 'penthouse'];
const FACADE = ['facade', 'facadeApprox', 'wallInside', 'glass', 'band', 'base', 'frame', 'door'];
// room materials (one variant per scene zone, so a room can be dimmed on its own)
const ROOM = ['room', 'roomEnd', 'floorTint', 'trim', 'stair', 'metal', 'runner', 'unitDoor', 'light', 'concrete', 'cab', 'equipment',
  'equipmentDark', 'panel', 'duct', 'pipe', 'bin', 'binAlt', 'paint', 'carBody', 'carGlass', 'tire'];
const DIM = 0.42;                // how far unselected rooms fade toward the sky colour

// Clamp a number to the range 0 to 1.
const clamp01 = (v) => Math.min(1, Math.max(0, v));
// Cubic ease-in-out for 0 to 1.
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Create the X-Ray's Three.js scene in a container and return the API the page drives it with.
export function createXrayScene(container, { onSelect, onHover, onItem, onItemHover, onFinding, onContextLost, palette, reducedMotion }) {
  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'xr-canvas';
  const chip = document.createElement('div');
  chip.className = 'xr-hoverchip';
  chip.hidden = true;
  chip.setAttribute('aria-hidden', 'true');
  container.append(canvasWrap, chip);
  // the overlay board's tiles: selecting one opens its item in the side panel, hovering one lights its row
  const boardView = createBoardView(container, {
    onPick: (col) => { if (state.items.has(col)) onItem?.(col, 'records'); },
    onHover: (col) => onItemHover?.(col),
  });
  // a category callout selects (or clears) its category; a finding callout ("t:<target>") selects its finding
  const notes = createAnnotations(container, {
    onSelect: (k) => {
      if (k.startsWith('t:')) { const g = state.groups.get(k); if (g) onFinding?.(g.items.some((f) => f.col === state.finding) ? null : g.items[0].col); return; }
      onSelect(k === state.selected ? null : k);
    },
    onHover: (k) => { if (k?.startsWith('t:')) { state.hotTarget = k; requestRender(); } else { if (state.hotTarget) { state.hotTarget = null; requestRender(); } setHover(k); } },
  });

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvasWrap.append(renderer.domElement);
  const el = renderer.domElement;
  el.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog(0xffffff, 200, 800);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  scene.environment = envTex;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 6000);

  // sky fill, a key sun (shadows) and a weak cool fill from the opposite side for modelling
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d0c2, 0.62);
  const sun = new THREE.DirectionalLight(0xfff3e2, 3.0);
  const fill = new THREE.DirectionalLight(0xdfe8f5, 0.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.08;
  sun.shadow.radius = 3;
  scene.add(hemi, sun, sun.target, fill, fill.target);

  const kit = createMaterials(THREE);
  const mat = kit.mat;
  // the notch: six planes, intersected. Region = a ∈ (aMin, aMax), b ∈ (bMin, bMax), y ∈ (y0, y1) in the
  // active corner's frame. Planes start "closed" (an empty region).
  const planes = Array.from({ length: 6 }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), -1e6));
  const CLIPPED = new Set([...FACADE, ...ROOF, 'outline']);
  // Give the materials the cutaway may slice their clipping planes (once each).
  function clipMaterials() {
    for (const m of kit.all()) {
      if (!CLIPPED.has(m.userData.name) || m.clippingPlanes?.length) continue;
      m.clippingPlanes = planes;
      m.clipIntersection = true;
      m.clipShadows = true;
      if (m.isMeshStandardMaterial) {
        m.side = THREE.DoubleSide;           // cut walls show their inner faces
        // …but a double-sided material also draws both faces into the shadow map, so every lit wall shadows
        // itself (acne: patchy, blotchy façades). Only back faces cast, as for an ordinary single-sided material.
        m.shadowSide = THREE.BackSide;
      }
      m.needsUpdate = true;
    }
  }
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 96), mat('ground'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.4;
  ground.receiveShadow = true;
  ground.raycast = () => {};
  scene.add(ground);

  const controls = new OrbitControls(camera, el);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.8;
  controls.panSpeed = 0.6;
  controls.screenSpacePanning = true;
  controls.minPolarAngle = THREE.MathUtils.degToRad(15);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(84);
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

  const state = {
    mode: 'exterior', selected: null, hover: null, statuses: {}, labels: {}, palette, disposed: false,
    building: null, sheet: null, home: null, atHome: false,
    corner: null, cut: null,         // active corner key and its built room stack
    open: 0, pending: null,          // notch openness 0..1; corner waiting for the notch to close
    dragging: false,
    dim: Object.fromEntries(ZONES.map((z) => [z, 0])),
    items: new Map(),                // every record tile's item: col -> { label, text, zone }
    spots: new Map(),                // rated objects: object -> { zone, label, cls, items: [{ col, label, text }] }
    hotSpot: null,                   // the object hovered, or whose item is hovered in the list
    findings: [],                    // the selected category's findings: [{ col, label, num, max, target, area, zone }]
    finding: null,                   // the finding chosen (an item column), or null
    groups: new Map(),               // callout key "t:<target>" -> { key, target, items } (findings sharing a target)
    hotTarget: null,                 // the finding callout under the pointer
    facadePick: {},                  // façade target -> index of the instance its callout points at
  };

  // ---- building --------------------------------------------------------------------------------------
  function setBuilding(entry, opts = {}) {
    clearBuilding();
    const b = buildBuilding(THREE, entry, mat, opts);
    state.building = b;
    scene.add(b.root);
    const bb = b.bounds;
    const R = Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z, bb.max.y) / 2;
    const span = Math.max(260, R * 7);
    ground.scale.setScalar(span);
    camera.far = span * 4;
    camera.updateProjectionMatrix();
    b.R = R;
    b.facadeTargets = facadeTargets(b);
    state.facadePick = {};
    state.open = 0;
    state.pending = null;
    useCorner(b.plan.home);
    kit.applyPalette(state.palette, state.statuses);
    applyColours();
    clipMaterials();
    state.home = null;          // a new building always gets its own fitted view
    frameHome(false, 'none');
    placeLights();
    syncOpen(true);
    applyVisuals();
  }
  // Remove the current building and its board from the scene and free their GPU memory.
  function clearBuilding() {
    clearSheet();
    if (!state.building) return;
    scene.remove(state.building.root);
    state.building.dispose();
    state.building = null;
    state.cut = null;
  }
  // Remove the inspection board and free its geometry and textures.
  function clearSheet() {
    if (!state.sheet) return;
    state.sheet.parent?.remove(state.sheet);
    state.sheet.userData.dispose();
    state.sheet = null;
  }
  // One record tile (both faces) drawn larger, so a row in the list can be found on the sheet.
  function hoverItem(col) {
    // the objects this item colours glow while it is hovered in the list
    const spots = col ? [...state.spots].filter(([, sp]) => sp.items.some((i) => i.col === col)).map(([k]) => k) : [];
    state.hotSpots = new Set(spots);
    state.sheet?.traverse((m) => {
      if (!m.userData.tile) return;
      m.userData.baseScale ??= m.scale.clone();
      m.scale.copy(m.userData.baseScale);
      if (m.userData.item === col) m.scale.set(m.userData.baseScale.x * 1.08, m.userData.baseScale.y * 1.08, m.userData.baseScale.z * 2);   // proud of the board, clear of its neighbours
    });
    requestRender();
  }
  // items: [{ col, cls, label, text }] — the record items of the inspection shown and their rating classes
  function indexItems() {
    state.items = new Map((state.records ?? []).map((i) => [i.col, { ...i, zone: 'records' }]));
  }
  const tileVariant = (it) => `${it.cls}:${it.num ?? ''}:${it.col}`;
  // Show these record items as tiles on the board and in the overlay copy.
  function setRecords(items) {
    state.records = items;
    tileTargets.clear();
    boardPts = null;
    boardView.build(items);
    indexItems();
    if (!state.building) return;
    clearSheet();
    const list = items.length ? items : [{ col: 'none', cls: 'none' }];
    state.sheet = buildRecordSheet(THREE, state.building.records, list, (it) => mat('tile', tileVariant(it)), mat('board'), mat('sheetHead'), mat('trim', 'records'), mat('leader'));
    state.building.site.add(state.sheet);
    kit.applyPalette(state.palette, state.statuses);
    applyVisuals();
    requestRender();
  }
  // ---- objects coloured by their item's rating: { object: { zone, label, cls, items } } -----------------
  function setSpots(spots) {
    state.spots = new Map(Object.entries(spots));
    kit.setSpotClasses(Object.fromEntries([...state.spots].map(([k, sp]) => [k, sp.cls])));
    kit.applyPalette(state.palette, state.statuses);
    applyVisuals();
    requestRender();
  }
  // Cut the building open at one of its corners.
  function useCorner(key) {
    const b = state.building;
    state.corner = key;
    state.cut = b.cutawayAt(key);
    if (state.findings.length) setFindings(state.findings);   // a corner's rooms may hold a little less
    for (const o of b.interior.children) if (o.userData.cornerKey) o.visible = o.userData.cornerKey === key && state.open > 0.001;
    kit.applyPalette(state.palette, state.statuses);   // the first stack built creates the room materials
  }

  // ---- lights fitted to the building and the default view -----------------------------------------------
  function placeLights() {
    const b = state.building, h = state.home;
    if (!b || !h) return;
    const c = new THREE.Vector3((b.bounds.min.x + b.bounds.max.x) / 2, 0, (b.bounds.min.z + b.bounds.max.z) / 2);
    const az = h.theta - 0.85, el = THREE.MathUtils.degToRad(50);
    const d = b.R * 3 + b.H;
    sun.position.set(c.x + Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, c.z + Math.cos(az) * Math.cos(el) * d);
    sun.target.position.copy(c);
    fill.position.set(c.x - Math.sin(az) * d, d * 0.4, c.z - Math.cos(az) * d);
    fill.target.position.copy(c);
    const S = Math.max(b.R * 1.9, 40);
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: d * 2.5 });
    sun.shadow.camera.updateProjectionMatrix();
  }

  // ---- camera ----------------------------------------------------------------------------------------------
  const tall = () => { const b = state.building, bb = b.bounds; return b.H > Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 1.4; };
  // exterior: three-quarter view onto the long, street-facing façade; cutaway: looking into the open corner
  function homeAngles(mode) {
    const b = state.building;
    if (mode === 'exterior' || !state.cut) return { theta: Math.atan2(b.view.dx, -b.view.dy), phi: THREE.MathUtils.degToRad(tall() ? 66 : 60) };
    // low enough to see under the storey above the opening (the rooms are a few metres deep)
    const o = state.cut.out;
    return { theta: Math.atan2(o.x, o.z), phi: THREE.MathUtils.degToRad(76) };
  }
  // The whole model as points: footprint hull from the ground to the top (rooftop plant included), the
  // site elements beside it, and the records sheet when it shows. Neighbouring buildings are not included.
  function modelPoints(mode = state.mode) {
    const b = state.building;
    const top = topOf();
    const pts = [];
    for (const [x, z] of b.hull) pts.push([x, 0, z], [x, top, z]);
    for (const p of b.siteFrame) pts.push(p, [p[0], 0, p[2]]);
    if (mode !== 'exterior' && state.sheet) boxPoints(new THREE.Box3().setFromObject(state.sheet), pts);
    return pts;
  }
  // Add the eight corners of a box to a list of points.
  function boxPoints(bx, pts = []) {
    for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) pts.push([x, y, z]);
    return pts;
  }
  // The height of the building's highest part, including rooftop plant.
  function topOf() { const b = state.building; return Math.max(b.bounds.top + 0.9, b.plantTop); }
  // The camera never enters the building: whatever moved it, if it ends up inside the footprint prism
  // (plus a margin) it backs out along its own line of sight.
  function keepOutside() {
    const b = state.building;
    if (!b) return false;
    const t = controls.target, c = camera.position;
    const out = pushOutside([t.x, t.y, t.z], [c.x, c.y, c.z], b.hull, topOf(), Math.max(1.5, b.fh * 0.7));
    if (!out) return false;
    c.set(out[0], out[1], out[2]);
    return true;
  }
  // canvas kept free around the model: ~10% padding, and room for the label column at the sides
  function safeInsets(mode = state.mode) {
    const w = canvasWrap.clientWidth || 600, h = canvasWrap.clientHeight || 420;
    // room beside the model for the one selected annotation (Focus); otherwise only the padding
    const labels = w < 560 || mode !== 'focus' ? 0 : Math.min(150, w * 0.14);
    const side = Math.max(w * 0.07, labels) / w;
    return { l: side, r: side, t: h < 480 ? 0.08 : 0.1, b: h < 480 ? 0.07 : 0.09 };
  }
  // The camera's position around its target, as radius and angles.
  function currentSpherical() { return new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)); }
  // keep: 'none' = default angles for the mode, 'azimuth' = keep the reader's heading, 'both' = keep both
  function frameHome(animate = true, keep = 'none', ms = 800, mode = state.mode === 'focus' ? 'cutaway' : state.mode) {
    if (!state.building) return;
    const def = homeAngles(mode);
    let theta = def.theta, phi = def.phi;
    if (state.home && keep !== 'none') {
      const cur = currentSpherical();
      theta = cur.theta;
      if (keep === 'both') phi = cur.phi;
    }
    fitTo(modelPoints(mode), theta, phi, animate ? ms : 0, true);
    state.atHome = true;
  }
  // Move the camera so these points fill the view from the given angles.
  function fitTo(pts, theta, phi, ms, isHome = false) {
    const fit = fitView(pts, { theta, phi, fov: camera.fov, aspect: camera.aspect, insets: safeInsets(), near: camera.near * 4 });
    const target = new THREE.Vector3(...fit.target);
    if (isHome || !state.home) {
      const r = Math.max(...modelPoints('cutaway').map((p) => target.distanceTo(new THREE.Vector3(...p))));
      state.home = { target, dist: fit.distance, theta, phi, r };
      controls.minDistance = Math.max(4, r * 0.12);
      controls.maxDistance = Math.max(fit.distance * 2.6, controls.minDistance * 2);
      scene.fog.near = fit.distance * 1.25;
      scene.fog.far = fit.distance * 3.6;
    }
    // a framed view is always reachable by panning: the pan limit grows to include its target
    state.panLimit = Math.max(state.home.r * 0.9, target.distanceTo(state.home.target) + 1);
    moveTo(target, Math.max(fit.distance, controls.minDistance), theta, phi, ms);
  }
  // Animate the camera to a target, distance and angles.
  function moveTo(target, dist, azimuth, polar, ms = 700) {
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const fresh = s.radius < 1e-3;
    const t0 = controls.target.clone(), d0 = fresh ? dist : s.radius;
    const a0 = fresh ? (azimuth ?? 0.6) : s.theta, p0 = fresh ? (polar ?? 1.1) : s.phi;
    const az = azimuth ?? a0, po = polar ?? p0;
    let da = az - a0;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    const apply = (k) => {
      controls.target.lerpVectors(t0, target, k);
      camera.position.setFromSpherical(new THREE.Spherical(d0 + (dist - d0) * k, p0 + (po - p0) * k, a0 + da * k)).add(controls.target);
      keepOutside();
      camera.lookAt(controls.target);
    };
    tween('camera', 0, 1, (k) => apply(ease(k)), fresh || reducedMotion() ? 0 : ms);
  }
  // Focus: a room (with a margin of building around it), the records sheet, or the whole exterior.
  function focusZone(zone) {
    const b = state.building;
    if (!b) return;
    state.atHome = false;
    if (!zone) return frameHome(true, 'azimuth');
    if (state.finding && frameFinding()) return;
    if (zone === 'exterior') {
      const a = homeAngles('exterior'), cur = currentSpherical();
      return fitTo(modelPoints('exterior'), state.home ? cur.theta : a.theta, a.phi, 800);
    }
    if (zone === 'records') return focusBoard();
    let slot = state.cut?.slots.find((s) => s.zone === zone);
    // a chosen finding whose object stands in another room (the corridor's lights are a Building systems
    // item): that room is framed. One under a ceiling is seen from nearly level, so the ceiling shows.
    const fg = state.finding ? groupOf(state.finding) : null;
    const ft = fg && fg.target !== 'tile' ? targetBoxes(fg.target, fg.items[0].col) : null;
    if (ft?.room) slot = state.cut.slots.find((s) => s.box.containsPoint(ft.center)) ?? slot;
    if (!slot) return frameHome(true, 'azimuth');
    const ceiling = !!ft?.room && ft.center.y > slot.yf + slot.h * 0.75;
    // the room with enough building around it to tell where it sits (a storey below, most of one above, a
    // few metres to each side), plus the category's findings that are outside the room (the yard, the
    // outdoor waste enclosure…), looking into its long open side a little from above
    const bx = slot.box.clone();
    bx.min.y = Math.max(-0.4, bx.min.y - b.fh);
    bx.max.y += b.fh * 0.8;
    const pad = Math.min(4, Math.max(2, bx.getSize(new THREE.Vector3()).length() * 0.2));
    bx.expandByVector(new THREE.Vector3(pad, 0, pad));
    const pts = boxPoints(bx);
    const looks = [ft?.room ? anchorsOf({ ...ft, area: fg.area }) : [slot.anchor]];   // what the camera must see: the room (or the chosen object) and the findings outside it
    for (const g of shownGroups()) {
      const t = targetBoxes(g.target, g.items[0].col);
      if (t && !t.room && g.target !== 'tile') {
        for (const p of t.corners) pts.push([p.x, Math.max(0, p.y), p.z], [p.x, 0, p.z]);
        looks.push(anchorsOf({ ...t, area: g.area }));
      }
    }
    const c = state.cut.corner;
    const ox = -(c.aHat[0] * 0.3 + c.bHat[0]), oz = c.aHat[1] * 0.3 + c.bHat[1];
    const base = Math.atan2(ox, oz), phi = THREE.MathUtils.degToRad(74), d = THREE.MathUtils.degToRad;
    // into the open corner first; turned a little if that leaves a finding (the lawn, the outdoor waste
    // enclosure) behind the building. Otherwise the heading that sees the most of them.
    let pick = [base, phi], most = -1;
    const views = ceiling ? [0, 25, -25].flatMap((t) => [[t, 88], [t, 84]]) : looks.length > 1 ? [0, 25, -25, 45, -45].flatMap((t) => [[t, 74], [t, 62]]) : [[0, 74]];
    for (const [turn, pd] of views) {
      const th = base + d(turn), ph = d(pd);
      const fit = fitView(pts, { theta: th, phi: ph, fov: camera.fov, aspect: camera.aspect, insets: safeInsets(), near: camera.near * 4 });
      const cam = new THREE.Vector3().setFromSphericalCoords(Math.max(fit.distance, controls.minDistance), ph, th).add(new THREE.Vector3(...fit.target));
      if (pushOutside(fit.target, cam.toArray(), b.hull, topOf(), Math.max(1.5, b.fh * 0.7))) continue;
      const seen = looks.filter((ps) => ps.some((p) => !occludedFrom(cam, p))).length;
      if (seen > most) { most = seen; pick = [th, ph]; }
      if (seen === looks.length) break;
    }
    if (ceiling && most < 1) pick = [base, d(88)];
    fitTo(pts, pick[0], pick[1], 800);
  }
  // Focus on the inspection board: its full bounds (header and every tile) with padding, from the first
  // heading, face-on first, from which the camera is clear of the building AND sees every part of the board
  // (sight lines tested against the façade and roof). If none does, face-on; the overlay then shows it whole.
  function focusBoard() {
    const b = state.building;
    if (!state.sheet) return frameHome(true, 'azimuth');
    const box = new THREE.Box3().setFromObject(state.sheet.userData.board);
    box.expandByVector(new THREE.Vector3(0.9, 0.4, 0.9));
    box.min.y = 0;
    const pts = boxPoints(box);
    const r = b.records, n = new THREE.Vector3(r.at[0] - r.wall[0], 0, -(r.at[1] - r.wall[1])).normalize();
    const face = Math.atan2(n.x, n.z), d = THREE.MathUtils.degToRad;
    const phi = d(82);
    const samples = boardPoints();
    // the board is small beside a tall building: let the camera come close enough to read its tiles (the
    // zoom limit is set for the whole building; framing home sets it again)
    controls.minDistance = Math.min(controls.minDistance, 5);
    let outside = null;
    for (const t of [0, 18, -18, 34, -34, 50, -50, 66, -66]) {
      const th = face + d(t);
      const fit = fitView(pts, { theta: th, phi, fov: camera.fov, aspect: camera.aspect, insets: safeInsets(), near: camera.near * 4 });
      const cam = new THREE.Vector3().setFromSphericalCoords(Math.max(fit.distance, controls.minDistance), phi, th).add(new THREE.Vector3(...fit.target));
      if (pushOutside(fit.target, cam.toArray(), b.hull, topOf(), Math.max(1.5, b.fh * 0.7))) continue;
      outside ??= th;
      if (samples.some((p) => occludedFrom(cam, p))) continue;
      return fitTo(pts, th, phi, 800);
    }
    // no clear view: still never from inside the building (the overlay then shows the board whole)
    return fitTo(pts, outside ?? face, phi, 800);
  }
  // Focus on one finding whose target is outside the rooms (on the façade or the grounds): the object with
  // the ground under it and the part of the building beside it, so it reads where it sits. A target inside
  // a room is framed with its room (focusZone). Returns false when there is nothing to frame.
  function frameFinding() {
    const b = state.building, g = groupOf(state.finding);
    if (!g || g.target === 'tile') return false;
    const t = targetBoxes(g.target, g.items[0].col) ?? (b.facadeTargets[g.target] ? anyFacade(g.target) : null);
    if (!t || t.room) return false;
    const bx = new THREE.Box3().setFromPoints(t.corners);
    const pad = Math.max(3, bx.getSize(new THREE.Vector3()).length() * 0.5);
    bx.expandByVector(new THREE.Vector3(pad, 0, pad));
    bx.min.y = 0;
    bx.max.y = Math.max(bx.max.y + b.fh * 0.8, Math.min(b.H, b.fh * 1.5));
    const pts = boxPoints(bx);
    for (const [x, z] of b.hull) if (Math.hypot(x - t.center.x, z - t.center.z) < pad + 14) pts.push([x, 0, z], [x, Math.min(b.H, b.fh * 2), z]);
    const d = THREE.MathUtils.degToRad;
    // a site feature with no face of its own (the pool, the shed): seen from beyond it, looking back at the
    // building, so the building never stands between the camera and it
    const away = new THREE.Vector3(t.center.x - (b.bounds.min.x + b.bounds.max.x) / 2, 0, t.center.z - (b.bounds.min.z + b.bounds.max.z) / 2);
    const theta = t.normal ? Math.atan2(t.normal.x, t.normal.z) : away.length() > 1 ? Math.atan2(away.x, away.z) : state.home ? currentSpherical().theta : homeAngles('exterior').theta;
    fitTo(pts, theta, t.normal ? d(72) : d(62), 800);
    return true;
  }
  controls.addEventListener('start', () => { state.atHome = false; state.dragging = true; });
  controls.addEventListener('end', () => { state.dragging = false; });
  // keep panning near the building; in the cutaway, the opening follows the reader around the building
  controls.addEventListener('change', () => {
    if (state.home) {
      // (with a tolerance: re-clamping a target already on the limit would nudge it by float noise, and
      // OrbitControls would report that as a change on every frame, so rendering would never go idle)
      const c = state.home.target, lim = state.panLimit ?? state.home.r * 0.9, t = controls.target;
      const off = t.clone().sub(c);
      if (off.length() > lim + 0.01) { off.setLength(lim); t.copy(c).add(off); }
    }
    if (state.dragging && state.mode === 'cutaway' && state.building) {
      const d = camera.position.clone().sub(controls.target);
      const next = facingCorner(state.building.plan, d.x, -d.z, state.pending ?? state.corner);
      if (next !== (state.pending ?? state.corner)) switchCorner(next);
    }
    if (viewMoved(false)) requestRender();
  });
  // OrbitControls (0.160) re-clamps its target on every update, and for some coordinates that rounds back
  // and forth by ~1e-16; it then reports a change forever and rendering would never go idle. Motion below
  // a micrometre counts as none. `commit` = remember this view as the last one checked.
  const seen = { p: new THREE.Vector3(NaN, NaN, NaN), t: new THREE.Vector3(), q: new THREE.Quaternion() };
  // Notice a camera move and update the callouts that depend on it.
  function viewMoved(commit = true) {
    const moved = Number.isNaN(seen.p.x) || seen.p.distanceToSquared(camera.position) > 1e-12
      || seen.t.distanceToSquared(controls.target) > 1e-12 || 1 - Math.abs(seen.q.dot(camera.quaternion)) > 1e-12;
    if (commit) { seen.p.copy(camera.position); seen.t.copy(controls.target); seen.q.copy(camera.quaternion); }
    return moved;
  }

  // ---- the notch -----------------------------------------------------------------------------------
  const openTarget = () => (state.mode === 'exterior' || (state.mode === 'focus' && state.selected === 'exterior') ? 0 : 1);
  // Animate the cutaway open or closed to match the current mode.
  function syncOpen(instant = false) {
    if (state.pending) return;            // a corner switch is under way; it opens to the target itself
    const to = openTarget(), from = state.open;
    if (Math.abs(to - from) < 1e-4) return;
    tween('open', from, to, (x) => { state.open = x; }, instant || reducedMotion() ? 0 : (to > from ? OPEN_MS : CLOSE_MS) * Math.abs(to - from));
  }
  // close the notch, move it to another corner, open it again
  function switchCorner(key) {
    if (reducedMotion() || state.open < 0.01) { state.pending = null; useCorner(key); syncOpen(true); requestRender(); return; }
    state.pending = key;
    tween('open', state.open, 0, (x) => {
      state.open = x;
      if (x <= 0 && state.pending) {
        const k = state.pending;
        state.pending = null;
        useCorner(k);
        tweens.delete('open');
        tween('open', 0, openTarget(), (y) => { state.open = y; }, OPEN_MS * 0.8);
      }
    }, CLOSE_MS);
  }
  const aW = new THREE.Vector3(), bW = new THREE.Vector3(), kW = new THREE.Vector3();
  // Place the clipping planes that cut the notch into the building.
  function placeNotch() {
    const b = state.building, c = state.cut?.corner;
    const k = ease(clamp01(state.open));
    if (!c || k < 0.001) { planes[0].set(new THREE.Vector3(0, -1, 0), 1e6); planes[1].set(new THREE.Vector3(0, 1, 0), -1e6 + 1); for (let i = 2; i < 6; i++) planes[i].set(new THREE.Vector3(0, 1, 0), 1e6); return; }
    const P = b.plan;
    aW.set(c.aHat[0], 0, -c.aHat[1]); bW.set(c.bHat[0], 0, -c.bHat[1]); kW.set(c.K[0], 0, -c.K[1]);
    const ak = aW.dot(kW), bk = bW.dot(kW);
    const aMin = -c.ma - 2.4, bMin = -c.mb - 2.4;          // just outside the façade (balconies included)
    const aMax = THREE.MathUtils.lerp(aMin - 0.1, P.W, k), bMax = THREE.MathUtils.lerp(bMin - 0.1, P.D, k);
    planes[0].normal.copy(aW); planes[0].constant = -ak - aMax;          // a < aMax
    planes[1].normal.copy(aW).negate(); planes[1].constant = ak + aMin;  // a > aMin
    planes[2].normal.copy(bW); planes[2].constant = -bk - bMax;          // b < bMax
    planes[3].normal.copy(bW).negate(); planes[3].constant = bk + bMin;  // b > bMin
    planes[4].normal.set(0, -1, 0); planes[4].constant = P.yb + 0.005;   // y > floor of the stack
    planes[5].normal.set(0, 1, 0); planes[5].constant = -P.yt;           // y < ceiling of the stack
  }
  // a point inside the open notch (its clipped geometry is invisible, so it can't be picked or occlude)
  function inNotch(p, tol = 0) { return state.open > 0.01 && planes.every((pl) => pl.distanceToPoint(p) < tol); }

  // ---- appearance -------------------------------------------------------------------------------------------
  const tmpColor = new THREE.Color();
  // Apply the theme's sky, fog and ground colours.
  function applyColours() {
    const P = state.palette;
    scene.background.set(P.sky);
    scene.fog.color.set(P.sky);
    hemi.groundColor.set(P.ground);
    for (const m of kit.all()) if (m.emissive && m.userData.name !== 'light') m.emissive.set(P.accent);
  }
  // Apply the current mode, selection and cutaway to every part of the building.
  function applyVisuals() {
    const b = state.building;
    if (!b) return;
    placeNotch();
    const k = ease(clamp01(state.open));
    const P = state.palette;
    // façade: never faded; outlined and faintly tinted when the exterior is selected or hovered
    const extSel = state.selected === 'exterior', extHot = state.hover === 'exterior';
    for (const bk of b.buckets) for (const n of FACADE) emissive(mat(n, bk.index), extSel ? 0.1 : extHot ? 0.06 : 0);
    for (const n of ROOF) emissive(mat(n), extSel ? 0.08 : 0);
    const ol = mat('outline');
    ol.color.set(extSel || extHot ? P.accent : P.outline);
    ol.opacity = extSel ? 0.95 : 0.75;
    // rooms: the active corner's stack shows while the notch is open
    for (const o of b.interior.children) if (o.userData.cornerKey) o.visible = o === state.cut?.group && k > 0.001;
    for (const z of SCENES) {
      const d = state.dim[z];
      for (const n of ROOM) {
        const m = kit.peek(n, z);
        if (!m) continue;
        m.color.copy(m.userData.baseColor).lerp(tmpColor.set(P.sky), d);
        if (n !== 'light') m.emissiveIntensity = state.hover === z && state.selected !== z ? 0.06 : 0;
      }
      const edge = kit.peek('slotEdge', z);
      if (edge) edge.opacity = k * (state.selected === z ? 0.95 : state.hover === z ? 0.55 : 0);
    }
    mat('cutLine').opacity = 0.85 * k;
    // rated objects in the rooms fade with their room; the one hovered (or whose item is hovered) glows
    const hot = new Set([...(state.hotSpots ?? []), state.hotSpot].filter(Boolean));
    for (const m of kit.all()) {
      const [z, spot] = String(m.userData.variant).split(':');
      if (!spot || !isNaN(+z) || !m.userData.baseColor) continue;
      m.color.copy(m.userData.baseColor).lerp(tmpColor.set(P.sky), state.dim[z] ?? 0);
      // hovered: glow in its own rating colour, so emphasis never changes the colour it reads as
      if (m.emissive && m.userData.name !== 'light') { m.emissive.set(P.rating[state.spots.get(spot)?.cls] ?? P.accent); m.emissiveIntensity = hot.has(spot) ? 0.22 : 0; }
    }
    // the façade's rated parts take their rating colours while the exterior is the category chosen
    const facadeSpot = { glass: 'windows', facade: 'walls', facadeApprox: 'walls', door: 'doors' };
    for (const bk of b.buckets) {
      for (const [n, spot] of [...Object.entries(facadeSpot).map(([n, sp]) => [kit.peek(n, bk.index), sp]), [kit.peek('glass', `${bk.index}:guards`), 'guards']]) {
        if (!n?.userData.baseColor) continue;
        const cls = state.spots.get(spot)?.cls;
        const c = extSel && cls && P.rating[cls] ? P.rating[cls] : null;   // 'none' (no rating) is grey
        n.color.copy(n.userData.baseColor);
        if (c) n.color.lerp(tmpColor.set(c), spot === 'walls' ? 0.55 : 0.82);
        if (hot.has(spot) && extSel) emissive(n, 0.22);
      }
    }
    if (state.sheet) {
      state.sheet.visible = state.mode !== 'exterior' || state.selected === 'records';
      const d = state.dim.records;
      for (const m of kit.named('tile').concat(kit.named('board'), kit.named('sheetHead'), [mat('trim', 'records')])) m.color.copy(m.userData.baseColor).lerp(tmpColor.set(P.sky), d);
      mat('leader').opacity = 0.6 * (1 - d);
    }
    // neighbouring massing recedes toward the background, more so in focus
    const recede = state.mode === 'focus' ? 0.6 : 0.45;
    mat('context').color.set(P.mat.context).lerp(tmpColor.set(P.sky), recede);
    mat('contextEdge').color.set(P.mat.contextEdge).lerp(tmpColor.set(P.sky), recede * 0.8);
  }
  // Set a material's glow, if it can glow.
  function emissive(m, v) { if (m.emissive) m.emissiveIntensity = v; }
  const dimTarget = (z) => (state.selected && state.selected !== z && state.mode !== 'exterior' ? (z === 'records' ? 0.5 : DIM) : 0);

  // context buildings between the camera and the selected building fade out
  // (sight lines to the building's middle and top, and in the cutaway to the room stack's bottom, middle
  // and the focused room, so even a low neighbour in front of the opening fades)
  const ray = new THREE.Ray(), hitPt = new THREE.Vector3(), focusPts = [];
  // Fade the neighbouring buildings that stand between the camera and this one.
  function fadeContext() {
    const b = state.building;
    if (!b) return;
    const bb = b.bounds;
    focusPts.length = 0;
    const mid = new THREE.Vector3((bb.min.x + bb.max.x) / 2, b.H * 0.4, (bb.min.z + bb.max.z) / 2);
    focusPts.push(mid, mid.clone().setY(b.H));
    if (state.mode !== 'exterior' && state.cut && state.open > 0.01) {
      const st = state.cut.stack, c = st.getCenter(new THREE.Vector3());
      focusPts.push(c, c.clone().setY(st.min.y + 0.8));
      const slot = state.cut.slots.find((x) => x.zone === state.selected);
      if (slot) focusPts.push(slot.box.getCenter(new THREE.Vector3()), slot.anchor);
    }
    if (state.selected === 'records' && state.sheet?.visible) {
      const sb = new THREE.Box3().setFromObject(state.sheet);
      focusPts.push(sb.getCenter(new THREE.Vector3()), sb.getCenter(new THREE.Vector3()).setY(sb.min.y + 0.4));
    }
    for (const m of b.context) {
      let hidden = false;
      for (const p of focusPts) {
        ray.origin.copy(camera.position);
        ray.direction.copy(p).sub(camera.position);
        const d = ray.direction.length();
        ray.direction.divideScalar(d);
        if (ray.intersectBox(m.userData.box, hitPt) && hitPt.distanceTo(camera.position) < d) { hidden = true; break; }
      }
      m.material = mat(hidden ? 'contextFaded' : 'context');
      m.children[0].material = mat(hidden ? 'contextEdgeFaded' : 'contextEdge');
      m.castShadow = !hidden;
      // A faded neighbour is drawn as ONE translucent layer: a depth-only pass first, then its colour only
      // where it is the nearest surface. Without it, overlapping neighbours (and each one's own back walls)
      // stack up into darker, patchy translucent shapes over the building.
      if (hidden && !m.userData.depth) {
        const d = new THREE.Mesh(m.geometry, mat('contextDepth'));
        d.raycast = () => {};
        d.renderOrder = 9;
        m.add(d);
        m.userData.depth = d;
      }
      if (m.userData.depth) m.userData.depth.visible = hidden;
      m.renderOrder = hidden ? 10 : 0;
      m.children[0].renderOrder = hidden ? 11 : 0;
    }
  }

  // ---- tweens + render on demand ---------------------------------------------------------------------------
  const tweens = new Map();
  // Animate one value from a start to an end over a duration (or set it at once).
  function tween(key, from, to, apply, ms) {
    if (!ms) { tweens.delete(key); apply(to); requestRender(); return; }
    tweens.set(key, { start: performance.now(), from, to, apply, ms });
    requestRender();
  }
  let frame = 0, last = 0;
  // Ask for one frame to be drawn (several requests in a frame share it).
  function requestRender() { if (!frame && !state.disposed) frame = requestAnimationFrame(renderFrame); }
  // Draw one frame: step the tweens and camera, render, then place the labels.
  function renderFrame(now) {
    frame = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    for (const [key, t] of [...tweens]) {
      const k = Math.min(1, (now - t.start) / t.ms);
      if (tweens.get(key) !== t) continue;
      t.apply(t.from + (t.to - t.from) * k);
      if (k >= 1 && tweens.get(key) === t) tweens.delete(key);
    }
    let settling = false;
    const rm = reducedMotion();
    for (const z of ZONES) {
      const target = dimTarget(z), cur = state.dim[z];
      if (Math.abs(target - cur) > 0.003) { state.dim[z] = rm ? target : cur + (target - cur) * Math.min(1, dt / 120); settling = !rm; } else state.dim[z] = target;
    }
    const damping = tweens.has('camera') ? false : controls.update() && viewMoved();
    applyVisuals();
    keepOutside();
    fadeContext();
    updateFindings();
    renderer.render(scene, camera);
    placeLabels();
    if (tweens.size || damping || settling) requestRender();
    else {
      last = 0;
      if (state.building) {
        const e = projectedExtent();
        canvasWrap.dataset.fit = [e.x0, e.y0, e.x1, e.y1].map((n) => n.toFixed(3)).join(',');
        canvasWrap.dataset.cam = `${camera.position.x.toFixed(2)},${camera.position.y.toFixed(2)},${camera.position.z.toFixed(2)}`;
        const t = controls.target;
        canvasWrap.dataset.target = `${t.x.toFixed(2)},${t.y.toFixed(2)},${t.z.toFixed(2)}`;
        canvasWrap.dataset.mode = state.mode;
        canvasWrap.dataset.corner = state.corner ?? '';
        canvasWrap.dataset.open = state.open.toFixed(2);
      }
    }
  }

  // ---- findings: what each concern points at -------------------------------------------------------------
  // A finding (one inspection item of the selected category) points at its target (ITEM_TARGETS): a room
  // object, a site object or area, a façade piece, or its record tile. Findings that share a target share
  // one callout. The target gets a solid outline in the category's severity colour (dashed for an
  // illustrative area), drawn unlit so the colour reads the same as the swatch in the panel.
  const EDGES = [];
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if ([1, 2, 4].includes(i ^ j)) EDGES.push([i, j]);
  const outlineRoot = new THREE.Group();
  scene.add(outlineRoot);
  const outlines = [];
  const MAX_GROUPS = 4;
  // The dashed outline for one highlighted object, created the first time it is needed.
  function outlineAt(k) {
    if (outlines[k]) return outlines[k];
    const m = new LineMaterial({ linewidth: 3, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, dashSize: 0.32, gapSize: 0.2 });
    m.resolution.set(canvasWrap.clientWidth || 600, canvasWrap.clientHeight || 420);
    const o = new LineSegments2(new LineSegmentsGeometry(), m);
    o.renderOrder = 20;
    o.frustumCulled = false;
    o.raycast = () => {};
    outlineRoot.add(o);
    return (outlines[k] = o);
  }
  // Fit an outline around a box's twelve edges.
  function setOutline(o, t) {
    if (o.userData.src === t) return;
    const pos = [];
    for (const [i, j] of EDGES) pos.push(t.corners[i].x, t.corners[i].y, t.corners[i].z, t.corners[j].x, t.corners[j].y, t.corners[j].z);
    o.geometry.dispose();
    o.geometry = new LineSegmentsGeometry().setPositions(pos);
    o.computeLineDistances();
    o.userData.src = t;
  }
  // façade pieces that stand for an exterior item: one candidate per instance, with its wall's outward normal
  function facadeTargets(b) {
    const out = { walls: [], windows: [], doors: [], guards: [] };
    const m4 = new THREE.Matrix4();
    for (const bk of b.buckets) for (const mesh of bk.group.children) {
      const list = mesh.isInstancedMesh && out[mesh.userData.spot];
      if (!list) continue;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m4);
        const t = { ...cornersTarget(THREE, m4), normal: bk.normal };
        // the callout ends on the piece's outer face, not inside the wall: that is the point the reader sees
        const out = Math.max(...t.corners.map((c) => c.clone().sub(t.center).dot(bk.normal)));
        t.anchor = t.center.clone().addScaledVector(bk.normal, out + 0.03);
        list.push(t);
      }
    }
    return out;
  }
  const ndcV = new THREE.Vector3();
  const onScreen = (p, m = 0.04) => { ndcV.copy(p).project(camera); return ndcV.z < 1 && Math.abs(ndcV.x) < 1 - m && Math.abs(ndcV.y) < 1 - m; };
  // the façade piece a callout points at: the one it already points at while that stays in view and faces
  // the reader (so the line doesn't hop between windows as the camera moves), else the best-facing piece
  // nearest the middle of the view
  function pickFacade(key) {
    const list = state.building.facadeTargets[key] ?? [];
    if (!list.length) return null;
    camDir.copy(camera.position).sub(controls.target).setY(0).normalize();
    const faces = (t) => t.normal.dot(camDir) > 0.25 && !inNotch(t.center);
    const cur = list[state.facadePick[key]];
    if (cur && faces(cur) && onScreen(cur.anchor) && !occluded(cur.anchor)) return cur;
    const ranked = [];
    list.forEach((t, i) => {
      if (!faces(t)) return;
      ndcV.copy(t.center).project(camera);
      if (ndcV.z >= 1) return;
      ranked.push([t.normal.dot(camDir) - 1.2 * Math.hypot(ndcV.x, ndcV.y) - 0.02 * t.center.y, i]);
    });
    ranked.sort((a, b) => b[0] - a[0]);
    for (const [, i] of ranked.slice(0, 16)) if (onScreen(list[i].anchor) && !occluded(list[i].anchor)) { state.facadePick[key] = i; return list[i]; }
    return null;
  }
  // the item a click on a rated object opens: the finding chosen if the object stands for it, else its lowest-rated item
  function spotItem(spot) {
    const items = state.spots.get(spot).items;
    return (items.find((i) => i.col === state.finding) ?? [...items].sort((a, b) => (a.num ?? 99) - (b.num ?? 99))[0]).col;
  }
  // does this building have the object at all (whether or not it is in view)?
  function hasTarget(key, col) {
    const b = state.building;
    if (b?.facadeTargets[key]) return b.facadeTargets[key].length > 0;
    return !!targetBoxes(key, col);
  }
  // a façade piece to frame when none is in view: the best-facing one toward the default view, low on the building
  function anyFacade(key) {
    const b = state.building, list = b.facadeTargets[key] ?? [];
    if (!list.length) return null;
    const v = new THREE.Vector3(b.view.dx, 0, -b.view.dy);
    let best = -Infinity, bi = 0;
    list.forEach((t, i) => { const sc = t.normal.dot(v) - Math.abs(t.center.y - Math.min(b.H * 0.3, 8)) * 0.05; if (sc > best) { best = sc; bi = i; } });
    state.facadePick[key] = bi;
    return list[bi];
  }
  const isAreaKey = (key) => key === 'corridor' || key === 'yard' || key === 'amenity';
  const tileTargets = new Map();
  // the world-space box a target key stands for (null when this building has no such object)
  function targetBoxes(key, col) {
    const b = state.building;
    if (!b) return null;
    if (key === 'tile') {
      if (!state.sheet) return null;
      if (!tileTargets.has(col)) {
        let mesh = null;
        state.sheet.traverse((o) => { if (!mesh && o.userData.item === col) mesh = o; });
        if (!mesh) return null;
        state.sheet.updateMatrixWorld(true);
        const m = mesh.matrixWorld.clone().multiply(new THREE.Matrix4().makeScale(1.25, 1.25, 4));   // a little outside the tile
        // the line ends on the tile's right edge, below its rating badge, so the marker covers neither the
        // icon, the name nor the badge
        // (both side edges: the callout takes the one on the outer side of the board, see placeLabels)
        tileTargets.set(col, { ...cornersTarget(THREE, m), anchor: new THREE.Vector3(0.4, -0.06, 0).applyMatrix4(m), tile: true,
          edges: [new THREE.Vector3(-0.4, -0.06, 0).applyMatrix4(m), new THREE.Vector3(0.4, -0.06, 0).applyMatrix4(m)] });
      }
      return tileTargets.get(col);
    }
    if (state.cut?.targets[key]) return state.cut.targets[key];
    if (b.targets[key]) return b.targets[key];
    if (b.facadeTargets[key]) return pickFacade(key);
    return null;
  }
  // where a target's line may end: its anchor, and for an area (the lawn, the corridor) points toward each end
  // too, so the line still finds it when part of the area is round a corner
  function anchorsOf(t) {
    const a = t.anchor ?? t.center;
    if (!t.area) {
      // an object: its anchor, then its centre and points toward each side of it, for when the anchor is
      // hidden from this view (the top of a rail behind the slab edge above the opening)
      if (t.tile || t.normal || !t.corners || !t.center) return [a];     // (a façade piece: its outer face only)
      const side = (i) => t.center.clone().lerp(t.corners[i].clone().lerp(t.corners[i ^ 2], 0.5), 0.55);
      return [a, t.center, side(0), side(1), side(4), side(5)];
    }
    const end = (bit) => t.corners.filter((_, i) => !!(i & 1) === bit).reduce((c, p) => c.add(p), new THREE.Vector3()).multiplyScalar(0.25);
    const top = (p) => p.setY(a.y);
    return [a, top(a.clone().lerp(end(false), 0.6)), top(a.clone().lerp(end(true), 0.6))];
  }
  // a target can be shown: a room's while the notch is open, a tile while the sheet shows
  const targetLive = (t) => !!t && (t.room ? state.open > 0.6 : t.tile ? !!state.sheet?.visible : true);
  // the finding a group's callout names: the one chosen, else its lowest-rated
  const shownItem = (g) => g.items.find((i) => i.col === state.finding) ?? g.items[0];
  // a finding's colour: its rating class on the 0–3 (or 1–5) rating palette; no rating = "Not evaluated" grey
  const findingColour = (f) => state.palette.rating[f.cls] ?? state.palette.rating.na;
  // The callout group that holds an item.
  function groupOf(col) { for (const g of state.groups.values()) if (g.items.some((f) => f.col === col)) return g; return null; }
  // up to MAX_GROUPS callouts, lowest-rated first; the chosen finding's always among them
  function shownGroups() {
    if (!state.selected) return [];
    const all = [...state.groups.values()];
    const top = all.slice(0, MAX_GROUPS), sel = groupOf(state.finding);
    if (sel && !top.includes(sel)) top[top.length - 1] = sel;
    return top;
  }
  // Group the inspection's findings into callouts by the object they point at.
  function setFindings(list) {
    state.findings = list ?? [];
    state.groups = new Map();
    for (const f of state.findings) {
      if (!f.target) continue;
      // an object this building doesn't have drawn (an amenity not on record, or one that didn't fit):
      // the finding points at its representative area instead, and says so
      let target = f.target, stand = false;
      if (f.fallback && state.building && !hasTarget(f.target, f.col)) { target = f.fallback; stand = true; }
      const key = `t:${target}${target === 'tile' ? `:${f.col}` : ''}${stand ? ':stand' : ''}`;
      if (!state.groups.has(key)) state.groups.set(key, { key, target, area: stand ? isAreaKey(target) : !!f.area, illustrative: !!f.illustrative, stand, items: [] });
      state.groups.get(key).items.push(f);
    }
    for (const g of state.groups.values()) g.items.sort((a, b) => (a.num ?? 99) - (b.num ?? 99));
    state.groups = new Map([...state.groups].sort(([, a], [, b]) => (a.items[0].num ?? 99) - (b.items[0].num ?? 99)));
    if (state.finding && !groupOf(state.finding)) state.finding = null;
    requestRender();
  }
  // outlines for the callouts shown, before the frame is drawn
  function updateFindings() {
    const P = state.palette;
    let k = 0;
    for (const g of state.groups.values()) g.anchor = null;
    for (const g of shownGroups()) {
      const t = targetBoxes(g.target, g.items[0].col);
      if (!targetLive(t)) continue;
      g.anchor = t.anchor ?? t.center;
      g.anchors = anchorsOf({ ...t, area: g.area });
      if (t.tile && state.boardOverlay) continue;      // the overlay shows the tile instead
      const o = outlineAt(k++);
      setOutline(o, t);
      const sel = g.items.some((f) => f.col === state.finding), hot = state.hotTarget === g.key;
      const m = o.material;
      // the item's OWN rating colour (the one shown in the callout), never its category's
      m.color.set(findingColour(shownItem(g)));
      m.linewidth = sel ? 4.5 : hot ? 3.5 : 2.5;
      o.renderOrder = sel ? 22 : hot ? 21 : 20;       // the chosen item's outline draws over any it overlaps
      m.opacity = state.finding && !sel ? 0.45 : 1;
      if (m.dashed !== g.area) { m.dashed = g.area; m.needsUpdate = true; }
      o.visible = true;
    }
    for (; k < outlines.length; k++) outlines[k].visible = false;
  }

  // ---- annotations -------------------------------------------------------------------------------------------
  const v = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const camDir = new THREE.Vector3();
  // Where a category's label points: a spot on the part of the building it covers.
  function anchorOf(zone) {
    const b = state.building;
    if (zone === 'exterior') {
      // on the most camera-facing wall
      camDir.copy(camera.position).sub(controls.target).setY(0).normalize();
      let best = null, score = -Infinity;
      for (const bk of b.buckets) {
        if (bk.length < 2) continue;
        const s = bk.normal.dot(camDir);
        if (s > score) { score = s; best = bk; }
      }
      return best ? best.anchor.clone() : null;
    }
    if (zone === 'records') return state.sheet?.visible ? state.sheet.userData.top.clone().setY(state.sheet.userData.top.y + 0.2) : null;
    if (!state.cut || state.open < 0.6) return null;
    return state.cut.slots.find((s) => s.zone === zone)?.anchor.clone() ?? null;
  }
  // the board's outline corners, header and every tile centre (world), for the visibility tests
  let boardPts = null;
  // The board's corners and centre, for testing whether it is in view.
  function boardPoints() {
    if (boardPts) return boardPts;
    const pts = [];
    const board = state.sheet?.userData.board;
    if (!board) return pts;
    board.updateMatrixWorld(true);
    board.children.forEach((m, i) => {
      if (!m.isMesh) return;
      if (i === 0) for (const c of cornersTarget(THREE, m.matrixWorld).corners) pts.push(c);          // the board
      else if (m.userData.tile && m.position.z > 0) pts.push(new THREE.Vector3().setFromMatrixPosition(m.matrixWorld));
    });
    return (boardPts = pts);
  }
  // is there façade or roof between `from` and `p`? (the open notch doesn't count)
  function occludedFrom(from, p) {
    const b = state.building;
    const dir = p.clone().sub(from);
    const d = dir.length();
    raycaster.set(from, dir.normalize());
    raycaster.far = Math.max(0, d - 0.25);
    return raycaster.intersectObjects([b.facadeRoot, b.roofRoot], true).some(blocks);
  }
  // The board can't be read in place: part of it is behind the building, off the canvas, or it is too small.
  // `was`: the overlay is showing now; coming back to the 3D board then needs a clearly better view, so the
  // two never flicker back and forth at the threshold
  function boardHidden(w, h, was = false) {
    const pts = boardPoints();
    if (!pts.length) return false;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) {
      v.copy(p).project(camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      if (v.z >= 1 || x < 2 || x > w - 2 || y < 2 || y > h - 2) { state.boardWhy = 'off-canvas'; return true; }
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    // too small to read, or seen too obliquely (edge-on, its tiles squeeze into a sliver)
    const k = was ? 1.15 : 1;
    // (each tile carries an icon and a short name: the board must be large enough for them to read)
    if (y1 - y0 < 170 * k || x1 - x0 < 360 * k) { state.boardWhy = `small ${Math.round(x1 - x0)}x${Math.round(y1 - y0)}`; return true; }
    const board = state.sheet.userData.board;
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(board.matrixWorld);
    const look = camera.position.clone().sub(pts[0]).normalize();
    if (Math.abs(normal.dot(look)) < (was ? 0.55 : 0.45)) { state.boardWhy = 'edge-on'; return true; }
    state.boardWhy = 'behind';
    return pts.some((p) => occludedFrom(camera.position, p));
  }
  // True when the building hides a point from the camera.
  function occluded(p) {
    const b = state.building;
    const dir = p.clone().sub(camera.position);
    const d = dir.length();
    raycaster.set(camera.position, dir.normalize());
    raycaster.far = d - 0.6;
    return raycaster.intersectObjects([b.facadeRoot, b.roofRoot], true).some(blocks);
  }
  // does a ray hit hide what's behind it? Only geometry that is drawn: the raycaster also reports hidden
  // objects (a façade storey switched off), faded ones and parts the cut clips away
  function blocks(h) {
    // (a ray grazing the edge of the opening crosses a sliver of façade a few centimetres thick: that hides nothing)
    if (!shown(h.object) || inNotch(h.point, 0.15)) return false;
    const m = Array.isArray(h.object.material) ? h.object.material[0] : h.object.material;
    if (m?.transparent && m.opacity < 0.25) return false;
    return true;
  }
  // Project the callouts and category labels to the screen and lay them out without overlaps.
  function placeLabels() {
    const b = state.building;
    const w = canvasWrap.clientWidth, h = canvasWrap.clientHeight;
    if (!b) { notes.update([], { w, h }); return; }
    const ext = projectedExtent();
    const items = [];
    const P = state.palette;
    // the inspection board, when it is the category chosen but can't be read in place: shown whole in an
    // overlay inside the viewer, with a line to where it stands
    const wantBoard = state.selected === 'records' && !!state.sheet?.visible;
    // (the margin against flicker holds only for a decision made with the camera still: one made mid-flight
    // is taken again once the camera lands)
    const flying = tweens.has('camera');
    const was = !!state.boardOverlay && !state.overlayInFlight;
    state.boardOverlay = wantBoard && boardHidden(w, h, was);
    state.overlayInFlight = flying;
    // one board at a time: the 3D board steps aside while the overlay shows it (its leader to the façade
    // stays, so the overlay's line still ends where the board stands)
    const board3d = state.sheet?.userData.board;
    if (board3d && board3d.visible === state.boardOverlay) { board3d.visible = !state.boardOverlay; requestRender(); }
    let boardAnchor = null;
    if (state.boardOverlay) {
      const top = state.sheet.userData.top;
      v.copy(top).project(camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      if (v.z < 1 && x > 0 && x < w && y > 0 && y < h) boardAnchor = [x, y];
    }
    boardView.show(state.boardOverlay, boardAnchor, { hot: state.items.has(state.finding) ? state.finding : null, head: P.overlay[state.statuses.records ?? 'none'] });
    for (const zone of ZONES) {
      const l = state.labels[zone];
      if (!l) continue;
      const hot = zone === state.hover, sel = zone === state.selected;
      // One annotation at a time, so the building stays the focus: the selected category, or whatever is
      // hovered. The category list beside the model names every category; nothing else floats over it.
      const show = sel || hot;
      const p = show ? anchorOf(zone) : null;
      let x = 0, y = 0, visible = false;
      if (p) {
        v.copy(p).project(camera);
        x = (v.x * 0.5 + 0.5) * w; y = (-v.y * 0.5 + 0.5) * h;
        visible = v.z < 1 && x > 4 && x < w - 4 && y > 4 && y < h - 4;
        if (visible && zone !== 'exterior' && occluded(p)) visible = false;
      }
      items.push({
        // the selected callout has room for the panel's full name
        key: zone, x, y, visible, title: sel && l.name ? l.name : l.title, sub: l.sub, status: l.status, hot, selected: sel && !state.finding,
        dim: (!!state.selected && !sel) || (sel && !!state.finding), compact: !sel && !hot, color: P.overlay[l.status],
      });
    }
    // one callout per finding target, pointing at the object (or illustrative area) itself
    for (const g of shownGroups()) {
      const f = shownItem(g);
      let x = 0, y = 0, visible = false;
      let side;
      if (g.target === 'tile' && state.boardOverlay) {
        // the board is shown in the overlay: its tile is outlined and named in the board's own caption, so no
        // line is drawn across the other tiles
        g.why = 'in-board';
        const c = boardView.tileCentre(f.col);
        if (c) [x, y] = c;
      } else if (g.target === 'tile' && targetBoxes('tile', f.col)?.edges) {
        // a tile on the 3D board: its callout goes on the side of the board the tile is on, and the line ends
        // on the tile's outer edge, so it crosses as few other tiles as possible
        const t = targetBoxes('tile', f.col);
        const px = (p) => { v.copy(p).project(camera); return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h, v.z]; };
        let bx = 0; const bp = boardPoints().slice(0, 8);
        for (const p of bp) bx += px(p)[0] / bp.length;
        const [ex0, ex1] = t.edges.map(px);
        const left = (ex0[0] + ex1[0]) / 2 < bx;
        const e = left === (ex0[0] < ex1[0]) ? ex0 : ex1;
        side = left ? 'left' : 'right';
        [x, y] = e;
        const p = left === (ex0[0] < ex1[0]) ? t.edges[0] : t.edges[1];
        visible = e[2] < 1 && x > 4 && x < w - 4 && y > 4 && y < h - 4 && !occluded(p);
        g.why = visible ? '' : 'occluded';
      } else if (g.anchor) {
        g.why = 'off-screen';
        for (const p of g.anchors ?? [g.anchor]) {
          v.copy(p).project(camera);
          x = (v.x * 0.5 + 0.5) * w; y = (-v.y * 0.5 + 0.5) * h;
          const inView = v.z < 1 && x > 4 && x < w - 4 && y > 4 && y < h - 4;
          visible = inView && !occluded(p);
          if (visible) { g.why = ''; break; }
          if (inView) g.why = 'occluded';
        }
      }
      // the object's on-screen box: its label must not cover it
      let keep = null;
      const tb = visible && !(g.target === 'tile' && state.boardOverlay) ? targetBoxes(g.target, f.col) : null;
      if (tb?.corners && !tb.area) {
        keep = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        for (const c of tb.corners) {
          v.copy(c).project(camera);
          if (v.z >= 1) { keep = null; break; }
          const px = (v.x * 0.5 + 0.5) * w, py = (-v.y * 0.5 + 0.5) * h;
          keep.x0 = Math.min(keep.x0, px); keep.x1 = Math.max(keep.x1, px); keep.y0 = Math.min(keep.y0, py); keep.y1 = Math.max(keep.y1, py);
        }
        if (keep && (keep.x1 - keep.x0 > w * 0.6 || keep.y1 - keep.y0 > h * 0.6)) keep = null;   // filling the view: nothing to step around
      }
      const sel = g.items.includes(f) && f.col === state.finding;
      const more = g.items.length > 1 ? ` · +${g.items.length - 1} more here` : '';
      items.push({
        key: g.key, x, y, visible, title: f.label, swatch: `r-${f.cls}`, color: findingColour(f), selected: sel, hot: state.hotTarget === g.key,
        sub: `${f.num == null ? f.text : `Rated ${f.num} of ${f.max}`}${g.stand ? ` · not drawn on this model, shown ${isAreaKey(g.target) ? 'at a representative area' : 'on the nearest modelled part'}` : g.area ? ' · illustrative area' : g.illustrative ? ' · illustrative' : ''}${more}`,
        dim: !!state.finding && !sel, compact: false, finding: true, side, keep,
      });
    }
    notes.update(items, { w, h, x0: ext.x0 * w, x1: ext.x1 * w, avoid: boardView.rect() });
    // for tests and debugging: each finding callout's target and whether it is drawn
    canvasWrap.dataset.findings = items.filter((i) => i.finding).map((i) => `${i.key}:${i.visible ? 'shown' : state.groups.get(i.key)?.why === 'in-board' ? 'shown(board)' : state.groups.get(i.key)?.anchor ? `hidden(${state.groups.get(i.key).why ?? ''})` : 'no-target'}`).join(' ');
    // where each shown callout's line ends, in canvas pixels (for tests that click the object itself)
    canvasWrap.dataset.anchors = items.filter((i) => i.finding && (i.visible || state.groups.get(i.key)?.why === 'in-board')).map((i) => `${i.key}@${Math.round(i.x)},${Math.round(i.y)}`).join(' ');
    canvasWrap.dataset.board = state.boardOverlay ? `overlay(${state.boardWhy})` : wantBoard ? 'in-scene' : '';
  }
  // Replace the category labels and redraw.
  function setLabels(labels) { state.labels = labels; requestRender(); }
  // projected extent of the visible model, 0..1 of the canvas (y down)
  // (in Focus on a room, the room is the subject: its label goes beside the room, not beside a building
  // that fills the whole canvas, where it would be pushed back over the model)
  function projectedExtent() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const room = state.mode === 'focus' && state.cut?.slots.find((s) => s.zone === state.selected);
    for (const p of room ? boxPoints(room.box) : modelPoints(state.mode)) {
      v.set(p[0], p[1], p[2]).project(camera);
      const sx = v.x * 0.5 + 0.5, sy = -v.y * 0.5 + 0.5;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { x0, x1, y0, y1 };
  }

  // ---- picking -----------------------------------------------------------------------------------------------
  const ndc = new THREE.Vector2();
  // True when an object and all its parents are visible.
  function shown(o) { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; }
  // The rated object under the pointer, if any.
  function hitAt(ev) {
    const b = state.building;
    if (!b) return null;
    const r = el.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = Infinity;
    const targets = b.pickables.concat(state.cut && state.open > 0.5 ? state.cut.pickables : [], state.sheet?.visible ? [state.sheet] : []);
    const hits = raycaster.intersectObjects(targets, true).filter((h) => h.object.userData.zone && shown(h.object)
      && !(CLIPPED.has(materialName(h.object)) && inNotch(h.point)));
    return hits[0] ?? null;
  }
  // The name of an object's material (its part of the building).
  function materialName(o) { const m = Array.isArray(o.material) ? o.material[0] : o.material; return m.userData.name; }
  let hotItem = null;
  // a rated object answers to the pointer while its colours show: a room's in the open cutaway, the
  // façade's while the exterior is the category chosen
  const liveSpot = (u) => (u?.spot && state.spots.get(u.spot)?.items.length && (!u.facade || state.selected === 'exterior') ? u.spot : null);
  // Highlight what the pointer is over and report it to the page.
  function setHover(zone, ev, item = null, spot = null) {
    if (item !== hotItem) { hotItem = item; hoverItem(item); onItemHover?.(item); }
    if (spot !== state.hotSpot) {
      state.hotSpot = spot;
      onItemHover?.(spot ? state.spots.get(spot).items.map((i) => i.col) : null);
      requestRender();
    }
    if (zone !== state.hover) {
      state.hover = zone;
      el.style.cursor = zone ? 'pointer' : '';
      onHover?.(zone);
      requestRender();
    }
    const l = zone && state.labels[zone];
    chip.hidden = !l || !ev;
    if (l && ev) {
      const r = container.getBoundingClientRect();
      const it = item && state.items.get(item), sp = spot && state.spots.get(spot);
      chip.innerHTML = it ? `<b>${it.label}</b><span>${it.text}. Select to find it in the list.</span>`
        : sp ? `<b>${sp.label}</b><span>${sp.items.map((i) => `${i.label}: ${i.text.toLowerCase()}`).join(' · ')}. Select to find it in the list.</span>`
        : `<b>${l.name}</b><span>${l.summary}</span>`;
      let x = Math.min(ev.clientX - r.left + 14, r.width - 290), y = ev.clientY - r.top + 16;
      if (it && it.zone === 'records') {
        // a board tile: the chip sits above the board (or below it when there's no room), never over a tile
        const cw = canvasWrap.clientWidth, chh = canvasWrap.clientHeight;
        let bx0 = Infinity, by0 = Infinity, by1 = -Infinity;
        for (const p of boardPoints()) {
          v.copy(p).project(camera);
          bx0 = Math.min(bx0, (v.x * 0.5 + 0.5) * cw);
          by0 = Math.min(by0, (-v.y * 0.5 + 0.5) * chh); by1 = Math.max(by1, (-v.y * 0.5 + 0.5) * chh);
        }
        const hh = chip.offsetHeight || 54;
        x = Math.max(8, Math.min(bx0, r.width - 290));
        y = by0 - hh - 8 >= 4 ? by0 - hh - 8 : by1 + 8;
      }
      chip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
  }
  let down = null, moveFrame = 0, lastMove = null, clickTimer = 0;
  const onDown = (ev) => { down = { x: ev.clientX, y: ev.clientY }; };
  const onUp = (ev) => {
    if (!down) return;
    const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
    down = null;
    if (moved >= 5) return;
    clearTimeout(clickTimer);
    const h = hitAt(ev);
    // wait briefly so a double-click (fly to point) doesn't also toggle the selection
    clickTimer = setTimeout(() => {
      const z = h?.object.userData.zone ?? null, item = h?.object.userData.item, spot = liveSpot(h?.object.userData);
      if (item && state.items.has(item) && onItem) onItem(item, state.items.get(item).zone);   // a record tile opens that item in the list
      else if (spot && onItem) onItem(spotItem(spot), z);                                       // so does a rated object
      else onSelect(z && z === state.selected ? null : z);
    }, 230);
  };
  const onDbl = (ev) => {
    clearTimeout(clickTimer);
    const h = hitAt(ev);
    if (!h) return;
    state.atHome = false;
    moveTo(h.point, Math.max(controls.minDistance, camera.position.distanceTo(controls.target) * 0.6), null, null);
  };
  const onMove = (ev) => {
    if (ev.pointerType === 'touch' || down) return;
    lastMove = ev;
    if (moveFrame) return;
    moveFrame = requestAnimationFrame(() => { moveFrame = 0; if (!lastMove) return; const u = hitAt(lastMove)?.object.userData; setHover(u?.zone ?? null, lastMove, u?.item ?? null, liveSpot(u)); });
  };
  const onLeave = () => setHover(null);
  const onLost = (e) => { e.preventDefault(); onContextLost?.(); };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('dblclick', onDbl);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerleave', onLeave);
  el.addEventListener('webglcontextlost', onLost);

  // ---- size follows the viewer container -------------------------------------------------------------------------
  let lastSize = '';
  // Match the drawing buffer to the container's size; false when nothing changed.
  function resize() {
    // hidden (a parked X-Ray): keep the drawing buffer as it is until the view shows again
    if (!canvasWrap.clientWidth && lastSize) return false;
    const w = canvasWrap.clientWidth || 600, h = canvasWrap.clientHeight || 420;
    if (`${w}x${h}` === lastSize) return false;
    lastSize = `${w}x${h}`;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    for (const o of outlines) o.material.resolution.set(w, h);
    return true;
  }
  resize();
  const ro = new ResizeObserver(() => {
    if (!resize()) return;
    // stay framed: re-fit if the reader hasn't moved the camera themselves
    if (state.building && state.home) {
      if (state.atHome) frameHome(false, 'both');
      else if (state.mode === 'focus' && !state.dragging) focusZone(state.selected);
    }
    requestRender();
  });
  ro.observe(canvasWrap);

  // ---- modes -------------------------------------------------------------------------------------------------
  function setMode(mode) {
    if (!['exterior', 'cutaway', 'focus'].includes(mode)) mode = 'cutaway';
    if (mode === state.mode) return;
    state.mode = mode;
    syncOpen();
    if (mode === 'focus') focusZone(state.selected);
    else frameHome(true, state.atHome ? 'none' : 'azimuth');
  }

  return {
    setBuilding,
    setRecords,
    setSpots,
    setStatuses(s) { state.statuses = { ...s }; kit.applyPalette(state.palette, state.statuses); requestRender(); },
    setLabels,
    setSelected(zone) {
      if (zone === state.selected) return;
      state.selected = zone;
      syncOpen();
      requestRender();
      if (state.mode === 'focus' && zone) focusZone(zone);
    },
    setMode,
    setFindings,
    // the finding chosen (an item column of the selected category), or null
    setFinding(col) {
      if (col === state.finding) return;
      state.finding = col && groupOf(col) ? col : null;
      requestRender();
      if (state.mode === 'focus' && state.selected) focusZone(state.selected);
    },
    focus(zone) { focusZone(zone ?? state.selected); },
    // Reset view always brings the whole building back (the selection stays highlighted)
    reset() { frameHome(true, 'none'); },
    rotate(deg) {
      const s = currentSpherical();
      state.atHome = false;
      moveTo(controls.target.clone(), s.radius, s.theta + THREE.MathUtils.degToRad(deg), s.phi, 450);
      if (state.mode === 'cutaway' && state.building) {
        const th = s.theta + THREE.MathUtils.degToRad(deg);
        const next = facingCorner(state.building.plan, Math.sin(th), -Math.cos(th), state.corner);
        if (next !== state.corner) switchCorner(next);
      }
    },
    setPalette(p) { state.palette = p; kit.applyPalette(p, state.statuses); applyColours(); requestRender(); },
    hover: (z) => setHover(z),
    hoverItem,
    render: requestRender,
    dispose() {
      state.disposed = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(moveFrame);
      clearTimeout(clickTimer);
      tweens.clear();
      ro.disconnect();
      controls.dispose();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('dblclick', onDbl);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('webglcontextlost', onLost);
      clearBuilding();
      for (const o of outlines) { o.geometry.dispose(); o.material.dispose(); }
      ground.geometry.dispose();
      kit.dispose();
      envTex.dispose();
      pmrem.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvasWrap.remove();
      chip.remove();
      boardView.dispose();
      notes.dispose();
    },
  };
}
