// solution-anim.js
// Naplánuje animáciu riešenia: ktorá zápalka pôjde do ktorého cieľového slotu.
// Zápalky, ktoré už ležia v cieli, ostanú; ostatné sa priradia k najbližším voľným cieľom.
// Prebytočné (pri úlohách "odober") sa odložia do odkladacej plochy.

import { alignAngle } from './board.js';

/**
 * @param {import('./game.js').Game} game
 * @param {Set<string>} target  cieľová množina slotov
 * @returns {{match: object, slot: string|null, to: {x:number,y:number,a:number}}[]}
 */
export function planSolution(game, target) {
  const { puzzle, board, matches } = game;
  const staying = new Set();
  for (const m of matches) if (m.slot && target.has(m.slot)) staying.add(m.slot);

  const free = [...target].filter(id => !staying.has(id)).map(id => puzzle.bySlot.get(id));
  const movers = matches.filter(m => !(m.slot && target.has(m.slot)));
  const steps = [];

  // Ciele zľava doprava, aby animácia pôsobila prirodzene; každému najbližšiu voľnú zápalku.
  free.sort((a, b) => a.x - b.x || a.y - b.y);
  const pool = movers.slice();
  for (const s of free) {
    let bi = 0;
    let bd = Infinity;
    pool.forEach((m, i) => {
      const d = Math.hypot(m.x - s.x, m.y - s.y);
      if (d < bd) { bd = d; bi = i; }
    });
    const m = pool.splice(bi, 1)[0];
    if (!m) break;
    steps.push({ match: m, slot: s.id, to: { x: s.x, y: s.y, a: alignAngle(m.a, s.a) } });
  }

  // Zvyšok (odobraté zápalky) do odkladacej plochy.
  let trayIndex = 0;
  for (const m of pool) {
    if (!m.slot && board.inTray(m.x, m.y)) continue;
    const p = board.trayPos(trayIndex++);
    steps.push({ match: m, slot: null, to: { x: p.x, y: p.y, a: alignAngle(m.a, p.a) } });
  }

  // Najprv odchody do odkladacej plochy, potom príchody do cieľa: lepšie sa to sleduje.
  return steps.sort((a, b) => (a.slot === null ? 0 : 1) - (b.slot === null ? 0 : 1));
}
