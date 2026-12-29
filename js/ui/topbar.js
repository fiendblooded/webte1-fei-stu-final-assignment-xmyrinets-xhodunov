// ui/topbar.js
// Štatistiky v hornej lište: XP a úroveň.

import * as store from '../store.js';
import { t } from '../i18n.js';
import { icon } from './dom.js';

export function renderStats() {
  const box = document.getElementById('stats');
  if (!box) return;
  const xp = store.get().xp;
  const lv = store.levelOf(xp);
  const pct = Math.round((lv.into / lv.need) * 100);
  box.innerHTML = `
    <span class="stat stat--xp" title="${t('stats.xp', { n: xp })}">
      ${icon('bolt')}<b>${xp}</b><span class="sr-only">XP</span>
    </span>
    <span class="stat stat--level" title="${t('stats.level', { n: lv.level })}" style="--p:${pct}">
      <span class="lv-ring"><b>${lv.level}</b></span><span class="sr-only">${t('stats.level', { n: lv.level })}</span>
    </span>`;
}
