// Building X-Ray: one icon and a short label per record item, for the tiles of the inspection board. The
// same paths are drawn on the 3D board (canvas Path2D) and in the overlay copy (inline SVG), so both boards
// look alike. Paths are strokes on a 24 × 24 grid. Pure data: tested in Node.

const ICONS = {
  // a handset: who to call in an emergency
  'EMERGENCY CONTACT SIGN': { short: 'Emergency', d: 'M6 3.5h3.2l1.6 4.4-2.1 1.4a10.5 10.5 0 0 0 6 6l1.4-2.1 4.4 1.6v3.2a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4 5.5a2 2 0 0 1 2-2z' },
  // a pinned notice board on legs
  'TENANT NOTIFICATION BOARD': { short: 'Notices', d: 'M3 4h18v12H3z M7 16l-1.5 4.5 M17 16l1.5 4.5 M6.5 7.5h5v5h-5z M14 8h4 M14 11h3' },
  // a house-number plaque: a roof over a plate with a number sign
  'NUMBERING OF PROPERTY': { short: 'Numbering', d: 'M7 7.5l5-4.5 5 4.5 M4 7.5h16v12.5H4z M10.6 10l-1.2 7.5 M14.6 10l-1.2 7.5 M8 12.4h8.4 M7.6 15.2h8.4' },
  // a lightning bolt
  'ELECTRICAL SAFETY PLAN': { short: 'Electrical', d: 'M13.5 2.5L5.5 13.5h6l-1 8 8-11h-6z' },
  // a water drop: heat, water and power the building must keep running
  'VITAL SERVICE PLAN': { short: 'Vital services', d: 'M12 3c3.2 4.2 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.8-6.8 6-11z M9.2 14.5a2.8 2.8 0 0 0 2.8 2.8' },
  // a wrench
  'STATE OF GOOD REPAIR PLAN': { short: 'Repair plan', d: 'M15 3.5a5 5 0 0 0-4.6 6.9L3.6 17.2a2.1 2.1 0 0 0 3 3l6.8-6.8A5 5 0 0 0 20.3 9l-3 3-3.2-.8-.8-3.2 3-3a5 5 0 0 0-1.3-.5z' },
  // a bound logbook
  'MAINTENANCE LOG': { short: 'Maintenance', d: 'M5 3.5h12.5a1.5 1.5 0 0 1 1.5 1.5v15.5H6.5A1.5 1.5 0 0 1 5 19z M5 17.5a1.5 1.5 0 0 1 1.5-1.5H19 M8.5 7.5h7 M8.5 10.5h5' },
  // a clipboard with a list
  'CLEANING LOG': { short: 'Cleaning', d: 'M9 3h6v3H9z M9 4.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V5.5a1 1 0 0 0-1-1h-3 M8 10h8 M8 13.5h8 M8 17h5' },
  // a beetle
  'PEST CONTROL LOG': { short: 'Pest control', d: 'M12 8a4 4 0 0 1 4 4v3.5a4 4 0 0 1-8 0V12a4 4 0 0 1 4-4z M12 8V12 M9.5 4.5L11 7.5 M14.5 4.5L13 7.5 M8 12H4 M8 16H4.5 M16 12h4 M16 16h3.5' },
  // a speech bubble: tenants' requests
  'TENANT SERVICE REQUEST LOG': { short: 'Requests', d: 'M4 4.5h16v11H10l-5 4.5v-4.5H4z M8 8.5h8 M8 11.5h5' },
};
// any other record item: a document
const FALLBACK = { short: '', d: 'M6 3h9l4 4v14H6z M15 3v4h4 M9 12h6 M9 15.5h6' };

// A record item's icon and short label, or the document icon for others.
export function recordIcon(col) {
  const i = ICONS[col];
  return i ? { ...i, known: true } : { ...FALLBACK, known: false };
}
export const RECORD_ICON_COLS = Object.keys(ICONS);

// the icon as inline SVG, for the overlay board (currentColor strokes)
export function iconSvg(col, size = 22) {
  const { d } = recordIcon(col);
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
