// "Questions to ask the landlord" dialog, opened from the building card and the inspection page. The questions
// come from questions-model.js; "Copy questions" puts them on the clipboard as plain text to take to a viewing.

import { itemLabel, inspectionAge } from '../model.js';
import { landlordQuestions, GENERAL } from '../questions-model.js';
import { esc, titleCase, formatDate } from '../ui.js';

// opts: { rec, M, opener }
export function openQuestions({ rec, M, opener }) {
  let dlg = document.getElementById('questions-dialog');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'questions-dialog';
    dlg.className = 'bx-dialog';
    dlg.setAttribute('aria-labelledby', 'questions-title');
    document.body.append(dlg);
  }
  const name = titleCase(rec.address);
  const items = landlordQuestions(rec, M.byPeriod[rec.era].cats, itemLabel);
  const general = inspectionAge(rec, M).stale
    ? [`The last inspection here was on ${formatDate(rec.date)}. Has anything major broken or changed since?`, ...GENERAL] : GENERAL;

  dlg.innerHTML = `
    <div class="bx-dialog-head">
      <div><p class="place-kicker">${esc(name)}</p><h2 id="questions-title" tabindex="-1">Questions to ask the landlord</h2></div>
      <button type="button" class="popover-close" data-close aria-label="Close the questions">×</button>
    </div>
    <div class="bx-dialog-body q-body">
      <h3>From the ${formatDate(rec.date)} inspection</h3>
      ${items.length ? `<p class="bx-dialog-lede">${items.length} item${items.length === 1 ? ' was' : 's were'} rated poorly that day. ${items.length === 1 ? 'It' : 'They'} may have been fixed since, so ask.</p>
        <ol class="q-list">${items.map((q) => `<li><b>${esc(q.question)}</b><span>${esc(q.label)} · rated ${q.rating} of ${q.max}</span></li>`).join('')}</ol>`
      : '<p class="bx-dialog-lede">No item was rated poorly in this inspection.</p>'}
      <h3>Also worth asking</h3>
      <ul class="q-list">${general.map((q) => `<li><b>${esc(q)}</b></li>`).join('')}</ul>
      <p class="q-actions"><button type="button" class="btn btn-sm" data-copy>Copy questions</button> <span class="q-status" role="status"></span></p>
    </div>`;

  const text = [`Questions to ask about ${name}`, '',
    ...items.map((q) => `- ${q.question} (${q.label}: rated ${q.rating} of ${q.max} on ${formatDate(rec.date)})`),
    ...general.map((q) => `- ${q}`)].join('\n');
  dlg.onclick = async (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) { dlg.close(); return; }
    if (!e.target.closest('[data-copy]')) return;
    const status = dlg.querySelector('.q-status');
    try { await navigator.clipboard.writeText(text); status.textContent = 'Copied.'; }
    catch { status.textContent = 'Copying is blocked here. Select the text and copy it instead.'; }
  };
  dlg.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dlg.close(); } };
  dlg.onclose = () => { if (opener?.isConnected) opener.focus(); };
  dlg.showModal();
  dlg.querySelector('[data-close]').focus();
  dlg.querySelector('.q-body').scrollTop = 0;
}
