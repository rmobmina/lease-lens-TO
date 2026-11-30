// "Questions to ask the landlord": what to ask, from what one inspection rated poorly. Data only (no DOM), tested
// in tests/renter-tools.test.mjs. A rating describes the inspection day, so every question asks; none of them
// claims something is still wrong.

import { zoneProfile, zoneByKey } from './xray-model.js';

// First match wins (matched against the column name of either scoring system).
const ASK = [
  [/^EMERGENCY CONTACT SIGN$/, () => 'Where is the emergency contact sign posted, and who do I call after hours?'],
  [/^TENANT NOTIFICATION BOARD$/, () => 'Where are notices to tenants posted?'],
  [/^NUMBERING OF PROPERTY$/, () => 'Is the building number now clearly posted so emergency services can find it?'],
  [/\b(LOG|PLAN)$/, (label) => `Can I see the current ${label.toLowerCase()}?`],
  [/PEST/, () => 'Have there been pests in the building or this unit recently, and how are they treated?'],
  [/^ELEVATOR MAINTENANCE$|^ELEVATORS$/, () => 'How often has an elevator been out of service in the past year, and how long did repairs take?'],
  [/INTERCOM|^SECURITY$/, () => 'Do the intercom and entrance locks work right now? Can I try them?'],
  [/LIGHTING/, () => 'Have the lights been fixed? Can I see the hallways and stairwells after dark?'],
  [/LAUNDRY/, () => 'How many laundry machines are working now, and how quickly are broken ones repaired?'],
  [/WATER_PEN/, () => 'Has there been any leaking or water damage, and what was repaired?'],
  [/GARBAGE|RECEPTACLE|CHUTE/, () => 'How often are the garbage areas emptied and cleaned, and has that changed since the inspection?'],
  [/CLEANLINESS/, () => 'How often are the common areas cleaned?'],
];
// The question to ask about an item with no specific one.
const fallback = (label) => `${label}: what has been repaired or changed since the inspection?`;

export const GENERAL = [
  'Inspections don’t look inside units: are the heating, plumbing and hot water working well in this one?',
  'How do tenants report a repair, and how long does a fix usually take?',
  'Are any major repairs or renovations planned, and how would they affect this unit or the rent?',
];

// rec: one evaluation; cats: its file's item columns; label(col): the item's readable name.
// Returns one entry per item rated poorly, lowest mark first.
export function landlordQuestions(rec, cats, label) {
  const P = zoneProfile(rec, cats);
  return P.zones
    .flatMap((z) => z.items.filter((i) => i.poor).map((i) => {
      const name = label(i.col);
      const ask = ASK.find(([re]) => re.test(i.col));
      return { col: i.col, label: name, zone: zoneByKey.get(z.key).label, rating: i.rating, max: P.scale.max, question: (ask ? ask[1] : fallback)(name) };
    }))
    .sort((a, b) => a.rating - b.rating || a.label.localeCompare(b.label));
}
