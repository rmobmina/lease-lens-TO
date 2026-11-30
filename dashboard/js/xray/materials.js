// Building X-Ray: materials. One registry so the scene can restyle (palette, theme) and fade groups
// of materials without touching geometry. Colours come from CSS tokens (--xr-*) via the palette object.
//
//   Structure   off-white concrete, slate glazing, solid slabs — never recoloured by data
//   Rooms       the cutaway's illustrative rooms; one variant per category so a room can be dimmed alone.
//               The floor finish ("floorTint") carries the category's status, as a light tint. An object
//               that stands for an inspection item (variant "zone:object") takes the colour of its rating.
//   Tiles       record items on the inspection sheet: the item's icon and short name, its actual rating in a badge
//   Sheet       the board behind the tiles carries the records category's status, like a room's floor
//   Lines       silhouette, section lines where the cut meets the façade, the selected room's outline

import { recordIcon } from './record-icons.js';

const SPEC = {
  facade: { roughness: 0.86 }, wallInside: { roughness: 0.9 }, facadeApprox: { roughness: 0.9 }, band: { roughness: 0.8 },
  base: { roughness: 0.9 }, frame: { roughness: 0.5, metalness: 0.3 }, door: { roughness: 0.55, metalness: 0.35 },
  glass: { roughness: 0.16, metalness: 0.25, envMapIntensity: 1.1 },
  roof: { roughness: 0.95 }, roofEdge: { roughness: 0.9 }, parapet: { roughness: 0.85 }, penthouse: { roughness: 0.85 },
  floor: { roughness: 0.8 }, slabEdge: { roughness: 0.85 }, concrete: { roughness: 0.9 }, partition: { roughness: 0.85 }, poche: { roughness: 0.7 },
  equipment: { roughness: 0.45, metalness: 0.45 }, cab: { roughness: 0.45, metalness: 0.45 }, equipmentDark: { roughness: 0.5, metalness: 0.3 },
  car: { roughness: 0.4, metalness: 0.3 }, carGlass: { roughness: 0.2, metalness: 0.2 }, paint: { roughness: 0.7 },
  context: { roughness: 0.95 }, contextFaded: { roughness: 0.95, transparent: true, opacity: 0.18, depthWrite: false },
  ground: { roughness: 1 }, plinth: { roughness: 0.8 },
  pad: { roughness: 1 }, lawn: { roughness: 1 }, pool: { roughness: 0.15, metalness: 0.1 }, paving: { roughness: 0.95 }, asphalt: { roughness: 0.95 }, trunk: { roughness: 0.9 }, foliage: { roughness: 0.9, flatShading: true },
  tile: { roughness: 0.6 }, board: { roughness: 0.85 }, sheetHead: { roughness: 0.8 },
  room: { roughness: 0.92 }, roomEnd: { roughness: 0.92 }, floorTint: { roughness: 0.8 }, trim: { roughness: 0.7 }, stair: { roughness: 0.9 },
  metal: { roughness: 0.35, metalness: 0.6 }, runner: { roughness: 0.95 }, unitDoor: { roughness: 0.6 }, panel: { roughness: 0.5, metalness: 0.3 },
  duct: { roughness: 0.4, metalness: 0.5 }, pipe: { roughness: 0.35, metalness: 0.55 }, bin: { roughness: 0.7 }, binAlt: { roughness: 0.7 },
  carBody: { roughness: 0.35, metalness: 0.35 }, tire: { roughness: 0.9 },
  light: { roughness: 0.5, emissiveIntensity: 0.7 },
};
const LINES = { outline: 0.75, contextEdge: 0.35, contextEdgeFaded: 0.06, cutLine: 0.85, slotEdge: 0, leader: 0.6 };

// Create the X-Ray's shared materials and textures.
export function createMaterials(THREE) {
  const mats = new Map();
  const hatchFine = hatch(THREE, 0.5), hatchCoarse = hatch(THREE, 0.08);
  const contactTex = radial(THREE);
  const tileTex = new Map();
  let spotCls = {};            // object -> rating class of its (lowest-rated) item, e.g. { elevator: 'p3' }   // rating class -> canvas texture with the rating number, redrawn per palette

  // A named material (one per variant), created the first time it is asked for.
  function mat(name, variant = '') {
    const key = `${name}|${variant}`;
    let m = mats.get(key);
    if (m) return m;
    if (name === 'guide') {
      m = new THREE.LineDashedMaterial({ dashSize: 0.55, gapSize: 0.45, transparent: true, opacity: 0, depthWrite: false });
    } else if (name in LINES) {
      m = new THREE.LineBasicMaterial({ transparent: true, opacity: LINES[name], depthWrite: false });
      if (name === 'slotEdge') m.depthTest = false;      // the selected room's outline reads over its contents
    } else if (name === 'contextDepth') {
      // depth only, drawn just before a faded neighbour's colour (see fadeContext in scene.js)
      m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true });
    } else if (name === 'contact') {
      m = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: contactTex, transparent: true, opacity: 0.32, depthWrite: false });
    } else {
      const { envMapIntensity = 0.4, ...rest } = SPEC[name] ?? {};
      m = new THREE.MeshStandardMaterial({ envMapIntensity, emissiveIntensity: 0, ...rest });
    }
    m.userData = { name, variant, base: m.opacity };
    mats.set(key, m);
    return m;
  }

  // palette: from sections/xray.js readPalette(); statuses: zone -> 'ok' | 'some' | 'high' | 'none'
  function applyPalette(P, statuses) {
    for (const m of mats.values()) {
      const { name, variant } = m.userData;
      if (name === 'contact' || name === 'contextDepth') continue;
      if (name === 'slotEdge') { m.color.set(P.accent); continue; }
      if (name === 'floorTint') {
        // the room's floor: the neutral finish with a light tint of the category's status
        const s = statuses[variant] ?? 'none';
        m.color.set(P.mat.roomFloor).lerp(new THREE.Color(P.overlay[s]), FLOOR_TINT[s] ?? 0.42);
        setMap(m, s === 'none' ? hatchFine : null);
      } else if (name === 'light') {
        m.color.set(P.mat.light);
        m.emissive.set(P.mat.light);
      } else if (name === 'tile') {
        // a record tile: the item's icon and short name, with its rating as a small badge in its rating colour
        // (variant "p2:3:CLEANING LOG" = rating class, rating, item; "na::COL" = no rating: hatched, badge "–")
        const [cls, num, col = ''] = variant.split(':');
        m.color.set('#ffffff');
        setMap(m, recordTile(variant, col, num === '' || num == null ? null : num, P.rating[cls] ?? P.rating.none, P.ratingInk[cls] ?? '#1b2230'));
      } else if (name === 'board') {
        // the board behind the tiles: a light tint of the records category's status, as a room's floor has
        const s = statuses.records ?? 'none';
        m.color.set(P.mat.board).lerp(new THREE.Color(P.overlay[s]), (FLOOR_TINT[s] ?? 0.42) * 0.8);
        setMap(m, s === 'none' ? hatchFine : null);
      } else if (name === 'sheetHead') {
        // the header strip: the category status at full strength, the same colour as the legend swatch
        const s = statuses.records ?? 'none';
        m.color.set(P.overlay[s]);
        setMap(m, s === 'none' ? hatchFine : null);
      } else if (name === 'facadeApprox') {
        m.color.set(P.mat.facade);
        setMap(m, hatchCoarse);
      } else {
        m.color.set(P.mat[name] ?? P.mat.facade);
      }
      // a room object that stands for an inspection item: its rating colour, keeping a little of the
      // material so it still reads as an elevator cab, a stair or a cart
      const [zone, spot, part] = String(variant).split(':');
      const cls = spot && !part && isNaN(+zone) ? spotCls[spot] : null;     // a part keeps its own colour
      if (cls && P.rating[cls] && TINTED.has(cls)) {
        m.color.lerp(tint.set(P.rating[cls]), SPOT_TINT);
        if (name === 'light') m.emissive.copy(m.color);
      }
      m.userData.baseColor = m.color.clone();
    }
  }
  const tint = new THREE.Color();
  // Set a material's texture and flag it for update when it changed.
  function setMap(m, map) { if (m.map !== map) { m.map = map; m.needsUpdate = true; } }
  // A record tile's canvas texture: its icon and rating on the rating colour.
  function recordTile(variant, col, num, bg, ink) {
    const key = `${variant}|${bg}|${ink}`;
    const old = tileTex.get(variant);
    if (old?.userData.key === key) return old;
    const S = 256, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    // paper with a light wash of the rating colour, framed in it; unrated: hatched grey
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, S, S);
    g.globalAlpha = num == null ? 0.35 : 0.2;
    g.fillStyle = bg;
    g.fillRect(0, 0, S, S);
    g.globalAlpha = 1;
    if (num == null) {
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3;
      for (let k = -S; k < S; k += 16) { g.beginPath(); g.moveTo(k, S); g.lineTo(k + S, 0); g.stroke(); }
    }
    g.strokeStyle = bg; g.lineWidth = 16;
    g.strokeRect(8, 8, S - 16, S - 16);
    // the icon, the main visual
    const ic = recordIcon(col);
    g.save();
    g.translate(S / 2 - 60, 34);
    g.scale(5, 5);
    g.strokeStyle = '#1b2230'; g.lineWidth = 1.9; g.lineCap = g.lineJoin = 'round';
    g.stroke(new Path2D(ic.d));
    g.restore();
    // its short name under it
    g.fillStyle = '#1b2230';
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    let fs = 36;
    do { g.font = `600 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`; fs -= 2; } while (g.measureText(ic.short).width > S - 40 && fs > 20);
    g.fillText(ic.short, S / 2, S - 30);
    // the rating: a badge in the rating colour, top right
    g.beginPath(); g.arc(S - 50, 50, 36, 0, Math.PI * 2);
    g.fillStyle = bg; g.fill();
    g.lineWidth = 5; g.strokeStyle = '#ffffff'; g.stroke();
    g.fillStyle = num == null ? '#1b2230' : ink;
    g.font = '700 46px system-ui, -apple-system, "Segoe UI", sans-serif';
    g.textBaseline = 'middle';
    g.fillText(num == null ? '–' : String(num), S - 50, 53);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.userData.key = key;
    old?.dispose();
    tileTex.set(variant, t);
    return t;
  }

  return {
    mat,
    applyPalette,
    setSpotClasses(c) { spotCls = { ...c }; },
    all: () => mats.values(),
    peek: (name, variant = '') => mats.get(`${name}|${variant}`) ?? null,
    named: (name) => [...mats.values()].filter((m) => m.userData.name === name),
    dispose() { for (const m of mats.values()) m.dispose(); for (const t of tileTex.values()) t.dispose(); hatchFine.dispose(); hatchCoarse.dispose(); contactTex.dispose(); },
  };
}

// how far a room's floor moves toward its category's status colour. The no-problems blue is darker than
// the pinks, so it needs more to read as blue rather than grey on the light floor finish.
const FLOOR_TINT = { ok: 0.62, some: 0.42, high: 0.5, none: 0.42 };
// how far an object moves toward its rating colour, and the classes that colour it ('none': grey, no rating)
export const SPOT_TINT = 0.82;
const TINTED = new Set(['p0', 'p1', 'p2', 'p3', 'none']);

// A diagonal hatch texture for unevaluated parts.
function hatch(THREE, repeat) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(0,0,0,0.24)';
  g.lineWidth = 5;
  for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 64, 0); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// soft square-ish falloff for the contact shadow under the building
function radial(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 18, 64, 64, 64);
  grd.addColorStop(0, '#fff');
  grd.addColorStop(0.55, '#888');
  grd.addColorStop(1, '#000');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
