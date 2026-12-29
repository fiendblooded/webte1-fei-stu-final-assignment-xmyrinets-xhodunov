// game.js
// Jedna rozohraná úloha: zápalky, prichytávanie do slotov, otáčanie, počítanie ťahov,
// kontrola vyriešenia, reset do pôvodného stavu a prehratie riešenia.

import { L } from './glyphs.js';
import { isSolved, movesUsed, solutionTarget } from './puzzles.js';
import { planSolution } from './solution-anim.js';
import { easeInOut, alignAngle } from './board.js';

const SNAP_R = 0.42 * L;      // do akej vzdialenosti od stredu slotu sa zápalka prichytí
const AXIS_TOL = 12;          // tolerancia uhla v stupňoch
const ROT_SNAP_R = 0.22 * L;  // po otočení sa zápalka prichytí k slotu s rovnakým stredom

/** Rozdiel osí (zápalka otočená o 180° leží v tom istom slote). Výsledok 0..90. */
function axisDiff(a, b) {
  const d = (((a - b) % 180) + 180) % 180;
  return Math.min(d, 180 - d);
}

export class Game {
  /**
   * @param {object} puzzle model z puzzles.js
   * @param {import('./board.js').Board} board
   * @param {{onChange?: Function, onSolved?: Function}} hooks
   */
  constructor(puzzle, board, hooks = {}) {
    this.puzzle = puzzle;
    this.board = board;
    this.hooks = hooks;
    this.locked = false;       // počas prehrávania riešenia sa nedá hýbať
    this.solved = false;
    this.selected = null;
    this.initial = this.initialMatches();
  }

  /** Štartové rozloženie: jedna zápalka v každom štartovom slote. */
  initialMatches() {
    return this.puzzle.slots
      .filter(s => this.puzzle.start.has(s.id))
      .map((s, n) => ({ id: `m${n}`, x: s.x, y: s.y, a: s.a, slot: s.id }));
  }

  /** Spustí úlohu; ak existuje uložený rozohraný stav (z localStorage), obnoví ho. */
  start(saved) {
    let matches = this.initial.map(m => ({ ...m }));
    // Uložený stav sa použije, iba ak sedí k úlohe (napr. JSON sa medzitým nezmenil).
    if (saved && Array.isArray(saved.matches) && saved.matches.length === matches.length) {
      const valid = saved.matches.every(m => m.slot === null || this.puzzle.bySlot.has(m.slot));
      if (valid) matches = saved.matches.map((m, i) => ({ id: `m${i}`, x: m.x, y: m.y, a: m.a, slot: m.slot }));
    }
    this.matches = matches;
    this.board.setMatches(this.matches);
    this.solved = false;
    this.changed(false);
  }

  /** Stav na uloženie do localStorage (súradnice zaokrúhlené na desatiny). */
  serialize() {
    return { matches: this.matches.map(({ x, y, a, slot }) => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, a, slot })) };
  }

  occupied() {
    return new Set(this.matches.filter(m => m.slot).map(m => m.slot));
  }

  /** Voľné zápalky, ktoré ležia na doske mimo odkladacej plochy (pri presune nesmú zostať). */
  looseOnBoard() {
    return this.matches.filter(m => !m.slot && !this.board.inTray(m.x, m.y)).length;
  }

  movesUsed() {
    return movesUsed(this.puzzle, this.occupied());
  }

  isPristine() {
    return this.matches.every((m, i) => m.slot === this.initial[i].slot && (m.slot || (m.x === this.initial[i].x && m.y === this.initial[i].y)));
  }

  byId(id) {
    return this.matches.find(m => m.id === id);
  }

  /**
   * Kam by sa zápalka prichytila, keby ju hráč pustil teraz (voľný slot do vzdialenosti radius).
   * Vráti {slot, ok}: ok = os sedí; inak je to najbližší slot so zlým uhlom (treba otočiť),
   * alebo null, ak v okolí nie je žiadny slot.
   */
  snapTarget(m, angle = m.a, radius = SNAP_R) {
    const taken = new Set(this.matches.filter(x => x !== m && x.slot).map(x => x.slot));
    let best = null;
    let bestBad = null;
    for (const s of this.puzzle.slots) {
      if (taken.has(s.id)) continue;
      const d = Math.hypot(s.x - m.x, s.y - m.y);
      if (d > radius) continue;
      if (axisDiff(angle, s.a) <= AXIS_TOL) {
        if (!best || d < best.d) best = { slot: s, d };
      } else if (!bestBad || d < bestBad.d) {
        bestBad = { slot: s, d };
      }
    }
    if (best) return { slot: best.slot, ok: true };
    if (bestBad) return { slot: bestBad.slot, ok: false };
    return null;
  }

  /** Hráč zdvihol zápalku: uvoľní sa zo slotu. */
  lift(m) {
    m.slot = null;
  }

  /** Hráč pustil zápalku: prichytí sa do slotu, inak ostane voľne ležať. */
  drop(m) {
    const target = this.snapTarget(m);
    this.board.showGhost(null);
    if (target && target.ok) {
      m.slot = target.slot.id;
      this.board.animate(m, { x: target.slot.x, y: target.slot.y, a: alignAngle(m.a, target.slot.a) }, { duration: 140 });
    } else {
      m.slot = null;
      const p = this.board.clamp(m.x, m.y);
      if (p.x !== m.x || p.y !== m.y) this.board.animate(m, { ...p, a: m.a }, { duration: 160 });
    }
    this.changed();
  }

  /** Otočenie o krok úlohy (dir = 1 v smere hodinových ručičiek, -1 proti). */
  rotate(m, dir = 1, { dragging = false } = {}) {
    if (this.locked || !m) return;
    const a = m.a + dir * this.puzzle.rotationStep;
    if (dragging) {
      // Počas ťahania sa iba otočí; kam zapadne, sa rozhodne až po pustení.
      this.board.moveNow(m, m.x, m.y, a);
      return;
    }
    // Po otočení sa zápalka prichytí k slotu s takmer rovnakým stredom (napr. "−" -> "|" v plus).
    m.slot = null;
    const target = this.snapTarget(m, a, ROT_SNAP_R);
    if (target && target.ok) {
      const s = target.slot;
      m.slot = s.id;
      this.board.animate(m, { x: s.x, y: s.y, a: alignAngle(a, s.a) }, { duration: 170 });
    } else {
      this.board.animate(m, { x: m.x, y: m.y, a }, { duration: 170 });
    }
    this.changed();
    if (this.selected === m) setTimeout(() => this.board.showHandle(m), 180);
  }

  select(m) {
    if (this.selected) this.board.setState(this.selected.id, 'is-selected', false);
    this.selected = m || null;
    if (m) this.board.setState(m.id, 'is-selected', true);
    this.board.showHandle(m && !this.locked ? m : null);
  }

  /** Po každej zmene: prekresliť počítadlo, uložiť stav a skontrolovať, či je úloha vyriešená. */
  changed(check = true) {
    this.hooks.onChange?.(this);
    if (check && !this.locked && !this.solved && isSolved(this.puzzle, this.occupied(), this.looseOnBoard())) {
      this.solved = true;
      this.select(null);
      this.hooks.onSolved?.(this);
    }
  }

  /** Vráti všetky zápalky do pôvodnej polohy (tlačidlo Reset alebo dve zatrasenia). */
  async reset(duration = 380) {
    if (this.locked) return;
    this.select(null);
    this.solved = false;
    const jobs = this.matches.map((m, i) => {
      const s = this.initial[i];
      m.slot = s.slot;
      return this.board.animate(m, { x: s.x, y: s.y, a: alignAngle(m.a, s.a) }, { duration, delay: i * 12 });
    });
    this.changed(false);
    await Promise.all(jobs);
  }

  /**
   * Prehrá riešenie: najprv reset, potom presunie zápalky do cieľa jedna po druhej.
   * @param {number} index ktoré z riešení v JSON (úloha môže mať viac riešení)
   */
  async playSolution(index = 0) {
    this.select(null);
    if (!this.isPristine()) {
      await this.reset(300);
      await new Promise(r => setTimeout(r, 250));
    }
    this.locked = true;
    const target = solutionTarget(this.puzzle, index % this.puzzle.solutions.length);
    const plan = planSolution(this, target);
    const jobs = plan.map((step, i) => {
      step.match.slot = step.slot;
      return this.board.animate(step.match, step.to, { duration: 900, delay: 250 + i * 650, ease: easeInOut });
    });
    await Promise.all(jobs);
    this.locked = false;
    this.solved = true;
    this.changed(false);
  }
}
