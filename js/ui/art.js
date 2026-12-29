// ui/art.js
// Statické obrázky zo zápaliek (úvod, návod). Používajú rovnakú geometriu ako hra.

import { inferCells, layoutGlyphs, encodeGlyphs, L } from '../glyphs.js';

function matchMarkup(s, cls) {
  return `<g class="match ${cls}" transform="translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${s.a.toFixed(1)})">
    <rect class="m-stick" x="-46" y="-4.6" width="80" height="9.2" rx="1.6"/>
    <rect class="m-stick-hi" x="-45" y="-4.6" width="76" height="2.6" rx="1.2"/>
    <ellipse class="m-head" cx="35.5" cy="0" rx="10" ry="7.6"/>
    <ellipse class="m-head-hi" cx="38.5" cy="-2.6" rx="3.6" ry="1.9"/>
  </g>`;
}

/**
 * SVG výrazu zo zápaliek.
 * @param {string} str  napr. "6+4=4"
 * @param {{label?: string, cls?: string, mark?: string[], ghost?: string[], tight?: boolean}} opt
 *   mark  = id slotov, ktoré sa zvýraznia (presúvaná zápalka)
 *   ghost = id prázdnych slotov, ktoré sa ukážu prerušovane (odkiaľ zápalka odišla)
 *   tight = užší výrez pre samotné znamienko (bez výšky číslic)
 */
export function glyphSvg(str, opt = {}) {
  const types = inferCells([str]);
  const lay = layoutGlyphs(types, [str]);
  const on = encodeGlyphs(types, lay.cells, str);
  const mark = new Set(opt.mark || []);
  const ghosts = (opt.ghost || []).map(id => lay.slots.find(s => s.id === id)).filter(Boolean);
  const parts = lay.slots.filter(s => on.has(s.id)).map(s => matchMarkup(s, mark.has(s.id) ? 'is-mark' : ''));
  const ghostParts = ghosts.map(s => `<g class="ghost-static" transform="translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${s.a.toFixed(1)})"><rect x="-50" y="-9" width="100" height="18" rx="2"/></g>`);
  const pad = opt.tight ? 25 : 60;
  const half = opt.tight ? L / 2 : L;   // znamienka sú nižšie ako číslice
  return `<svg class="${opt.cls || 'art'}" viewBox="${-pad} ${-half - pad} ${lay.width + 2 * pad} ${2 * half + 2 * pad}" role="img" aria-label="${opt.label || str}">${ghostParts.join('')}${parts.join('')}</svg>`;
}
