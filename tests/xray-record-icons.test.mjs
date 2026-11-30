// Record tiles on the inspection board: each record item has its own icon and short name (record-icons.js),
// shared by the 3D board (canvas Path2D) and the overlay copy (inline SVG).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { recordIcon, iconSvg, RECORD_ICON_COLS } from '../dashboard/js/xray/record-icons.js';
import { XRAY_ZONES } from '../dashboard/js/xray-model.js';

const RECORDS = XRAY_ZONES.find((z) => z.key === 'records').items.cur;

test('every record item has its own icon and a short name that fits a tile', () => {
  const paths = new Set(), names = new Set();
  for (const col of RECORDS) {
    const ic = recordIcon(col);
    assert.ok(ic.known, `${col} has no icon`);
    assert.ok(ic.short && ic.short.length <= 14, `${col}: short name "${ic.short}" is too long for a tile`);
    assert.match(ic.d, /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/, `${col}: not a plain SVG path`);
    paths.add(ic.d); names.add(ic.short);
  }
  assert.equal(paths.size, RECORDS.length, 'two items share an icon');
  assert.equal(names.size, RECORDS.length, 'two items share a short name');
  assert.deepEqual([...RECORD_ICON_COLS].sort(), [...RECORDS].sort(), 'icons for items that are not record items');
});

test('the asked-for icons: house-number plaque, phone, clipboard', () => {
  assert.equal(recordIcon('NUMBERING OF PROPERTY').short, 'Numbering');
  assert.match(recordIcon('NUMBERING OF PROPERTY').d, /^M7 7\.5l5-4\.5 5 4\.5 M4 7\.5h16/, 'a roof over a plate');
  assert.equal(recordIcon('EMERGENCY CONTACT SIGN').short, 'Emergency');
  assert.equal(recordIcon('CLEANING LOG').short, 'Cleaning');
  assert.match(recordIcon('CLEANING LOG').d, /^M9 3h6v3H9z/, 'a clipboard clip');
  // an unknown item still gets a (generic) icon
  assert.equal(recordIcon('SOMETHING NEW').known, false);
  assert.ok(recordIcon('SOMETHING NEW').d.length > 10);
});

test('both boards draw the same icon: the overlay inlines the path, the 3D tile strokes it', async () => {
  const svg = iconSvg('CLEANING LOG');
  assert.ok(svg.includes(`d="${recordIcon('CLEANING LOG').d}"`));
  assert.match(svg, /aria-hidden="true"/);
  const mats = await readFile(new URL('../dashboard/js/xray/materials.js', import.meta.url), 'utf8');
  assert.match(mats, /new Path2D\(ic\.d\)/, 'the 3D tile draws the shared path');
  const view = await readFile(new URL('../dashboard/js/xray/board-view.js', import.meta.url), 'utf8');
  assert.match(view, /iconSvg\(t\.col/, 'the overlay draws the shared path');
  // tiles are buttons: named for assistive technology, they open the item, and their tip sits in a caption
  assert.match(view, /<button type="button" class="xr-board-tile/);
  assert.match(view, /aria-label=/);
  assert.match(view, /onPick\?\.\(el\.dataset\.col\)/);
  assert.match(view, /xr-board-caption/);
});

test('only one board shows at a time: the 3D board steps aside while the overlay shows', async () => {
  const src = await readFile(new URL('../dashboard/js/xray/scene.js', import.meta.url), 'utf8');
  assert.match(src, /board3d\.visible = !state\.boardOverlay/);
});
