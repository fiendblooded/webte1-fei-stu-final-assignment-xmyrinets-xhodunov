// board.js
// Vykreslenie hracej plochy do SVG: zápalky, ozdoby (čerešňa), odkladacia plocha,
// "duch" cieľového slotu a tlačidlo otočenia. Plocha sa škáluje cez viewBox, takže je
// responzívna na každom displeji. Animácie bežia v JS (requestAnimationFrame), aby ich
// vedel zachytiť aj videozáznam (recorder.js kreslí z rovnakých hodnôt rx/ry/ra).

import { L } from './glyphs.js';

const NS = 'http://www.w3.org/2000/svg';
const PAD = 0.7 * L;
const TRAY_H = 1.45 * L;

const easeOut = t => 1 - Math.pow(1 - t, 3);
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Uhol slotu najbližší k aktuálnemu uhlu zápalky. Slot pod 0° a pod 180° je to isté miesto,
 * takže zápalka sa pri prichytení otočí čo najmenej a hlavička ostane na svojej strane.
 */
export function alignAngle(current, slotA) {
  let best = slotA;
  for (const cand of [slotA - 360, slotA - 180, slotA, slotA + 180, slotA + 360]) {
    if (Math.abs(cand - current) < Math.abs(best - current)) best = cand;
  }
  return best;
}

function el(name, attrs = {}, parent) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

/** Tvar jednej zápalky (stred v 0,0, hlavička vpravo). Používa sa aj pre "ducha". */
function matchShape(g) {
  el('rect', { class: 'm-hit', x: -54, y: -22, width: 108, height: 44 }, g);
  el('rect', { class: 'm-sel', x: -55, y: -15, width: 110, height: 30, rx: 2 }, g);
  el('rect', { class: 'm-stick', x: -46, y: -4.6, width: 80, height: 9.2, rx: 1.6 }, g);
  el('rect', { class: 'm-stick-hi', x: -45, y: -4.6, width: 76, height: 2.6, rx: 1.2 }, g);
  el('ellipse', { class: 'm-head', cx: 35.5, cy: 0, rx: 10, ry: 7.6 }, g);
  el('ellipse', { class: 'm-head-hi', cx: 38.5, cy: -2.6, rx: 3.6, ry: 1.9 }, g);
}

export class Board {
  /**
   * @param {SVGSVGElement} svg
   * @param {object} puzzle  model z puzzles.js
   * @param {{trayLabel: string, matchLabel: (n:number)=>string}} labels
   */
  constructor(svg, puzzle, labels) {
    this.svg = svg;
    this.puzzle = puzzle;
    this.labels = labels;
    this.nodes = new Map();       // id zápalky -> <g>
    this.tweens = new Map();      // id zápalky -> animácia
    this.raf = 0;
    this.listeners = new Set();   // volané po každom snímku (napr. videozáznam)

    const b = puzzle.bounds;
    this.view = {
      x: b.x - PAD,
      y: b.y - PAD,
      w: Math.max(b.w + 2 * PAD, 4.6 * L),
      h: b.h + 2 * PAD + TRAY_H
    };
    if (this.view.w > b.w + 2 * PAD) this.view.x -= (this.view.w - b.w - 2 * PAD) / 2;
    this.tray = {
      x: this.view.x + 0.25 * L,
      y: b.y + b.h + PAD * 0.75,
      w: this.view.w - 0.5 * L,
      h: TRAY_H - 0.1 * L
    };
    this.build();
  }

  build() {
    const { svg, view, tray } = this;
    svg.innerHTML = '';
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    // Odkladacia plocha (na odobraté a náhradné zápalky)
    this.trayGroup = el('g', { class: 'tray' }, svg);
    el('rect', { x: tray.x, y: tray.y, width: tray.w, height: tray.h }, this.trayGroup);
    this.trayText = el('text', { x: tray.x + 14, y: tray.y + 24 }, this.trayGroup);
    this.trayText.textContent = this.labels.trayLabel;

    this.decorGroup = el('g', { class: 'decor' }, svg);
    for (const d of this.puzzle.decor) {
      if (d.type === 'cherry') {
        const g = el('g', { class: 'cherry', transform: `translate(${d.x} ${d.y})` }, this.decorGroup);
        el('path', { class: 'cherry-stem', d: 'M2 -14 C 6 -30, 16 -38, 26 -40' }, g);
        el('circle', { class: 'cherry-body', r: 15 }, g);
        el('ellipse', { class: 'cherry-hi', cx: -5, cy: -5, rx: 4.5, ry: 3 }, g);
      }
    }

    this.ghost = el('g', { class: 'ghost', visibility: 'hidden' }, svg);
    el('rect', { x: -50, y: -9, width: 100, height: 18, rx: 2 }, this.ghost);

    this.matchGroup = el('g', { class: 'matches' }, svg);

    this.handle = el('g', { class: 'rot-handle', visibility: 'hidden', role: 'button', tabindex: '-1' }, svg);
    el('circle', { r: 19 }, this.handle);
    el('path', { d: 'M7.5 0a7.5 7.5 0 1 1-2.2-5.3M7.5-8v4.5H3', transform: 'translate(-1 1)' }, this.handle);
  }

  setLabels(labels) {
    this.labels = labels;
    this.trayText.textContent = labels.trayLabel;
    let i = 1;
    for (const node of this.nodes.values()) node.setAttribute('aria-label', labels.matchLabel(i++));
  }

  /** Vytvorí uzly pre zápalky (pole objektov {id, x, y, a}). */
  setMatches(matches) {
    this.matchGroup.innerHTML = '';
    this.nodes.clear();
    this.matches = matches;
    matches.forEach((m, i) => {
      m.rx = m.x; m.ry = m.y; m.ra = m.a;
      const g = el('g', {
        class: 'match',
        tabindex: '0',
        role: 'button',
        'data-id': m.id,
        'aria-label': this.labels.matchLabel(i + 1)
      }, this.matchGroup);
      matchShape(g);
      this.nodes.set(m.id, g);
      this.place(m);
    });
  }

  place(m) {
    const node = this.nodes.get(m.id);
    if (node) node.setAttribute('transform', `translate(${m.rx.toFixed(2)} ${m.ry.toFixed(2)}) rotate(${m.ra.toFixed(2)})`);
  }

  /** Okamžité presunutie bez animácie (počas ťahania). */
  moveNow(m, x, y, a = m.a) {
    this.tweens.delete(m.id);
    m.x = m.rx = x; m.y = m.ry = y; m.a = m.ra = a;
    this.place(m);
    this.emitFrame();
  }

  /** Animovaný presun. Logická poloha sa zmení hneď, vykreslená plynulo. Vráti Promise. */
  animate(m, to, { duration = 220, delay = 0, ease = easeOut } = {}) {
    m.x = to.x; m.y = to.y; m.a = to.a;
    if (duration <= 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.delete(m.id);
      m.rx = to.x; m.ry = to.y; m.ra = to.a;
      this.place(m);
      this.emitFrame();
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const prev = this.tweens.get(m.id);
      if (prev) prev.resolve();
      this.tweens.set(m.id, {
        from: { x: m.rx, y: m.ry, a: m.ra },
        to,
        start: performance.now() + delay,
        duration,
        ease,
        resolve
      });
      this.loop();
    });
  }

  loop() {
    if (this.raf) return;
    const step = now => {
      this.raf = 0;
      for (const [id, tw] of this.tweens) {
        const m = this.matches.find(x => x.id === id);
        if (!m) { this.tweens.delete(id); continue; }
        const p = Math.min(1, Math.max(0, (now - tw.start) / tw.duration));
        const e = tw.ease(p);
        m.rx = tw.from.x + (tw.to.x - tw.from.x) * e;
        m.ry = tw.from.y + (tw.to.y - tw.from.y) * e;
        m.ra = tw.from.a + (tw.to.a - tw.from.a) * e;
        this.place(m);
        if (p >= 1) {
          this.tweens.delete(id);
          tw.resolve();
        }
      }
      this.emitFrame();
      if (this.tweens.size) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  onFrame(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emitFrame() {
    this.listeners.forEach(fn => fn());
  }

  /** Súradnice kurzora/prsta v jednotkách dosky. */
  toBoard(clientX, clientY) {
    const pt = this.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    return pt.matrixTransform(this.svg.getScreenCTM().inverse());
  }

  /** Koľko jednotiek dosky má jeden pixel obrazovky (na prah ťahania). */
  unitsPerPixel() {
    const ctm = this.svg.getScreenCTM();
    return ctm ? 1 / ctm.a : 1;
  }

  clamp(x, y) {
    const v = this.view;
    const m = 0.3 * L;
    return {
      x: Math.min(v.x + v.w - m, Math.max(v.x + m, x)),
      y: Math.min(v.y + v.h - m, Math.max(v.y + m, y))
    };
  }

  /** Miesto i-tej zápalky v odkladacej ploche (zvislo, hlavičkou hore). */
  trayPos(i) {
    const perRow = Math.max(1, Math.floor((this.tray.w - 0.6 * L) / (0.36 * L)));
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    return {
      x: this.tray.x + 0.45 * L + col * 0.36 * L,
      y: this.tray.y + this.tray.h / 2 + 0.12 * L + row * 0.2 * L,
      a: -90
    };
  }

  inTray(x, y) {
    const t = this.tray;
    return x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h;
  }

  showGhost(slot, ok) {
    if (!slot) {
      this.ghost.setAttribute('visibility', 'hidden');
      return;
    }
    this.ghost.setAttribute('visibility', 'visible');
    this.ghost.setAttribute('transform', `translate(${slot.x} ${slot.y}) rotate(${slot.a})`);
    this.ghost.classList.toggle('is-bad', !ok);
  }

  setState(id, cls, on) {
    const node = this.nodes.get(id);
    if (node) node.classList.toggle(cls, on);
  }

  /** Tlačidlo otočenia vedľa vybranej zápalky, kolmo na jej os. */
  showHandle(m) {
    if (!m) {
      this.handle.setAttribute('visibility', 'hidden');
      return;
    }
    const rad = m.a * Math.PI / 180;
    let nx = -Math.sin(rad);
    let ny = Math.cos(rad);
    if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) { nx = -nx; ny = -ny; }
    const p = this.clamp(m.x + nx * 42, m.y + ny * 42);
    this.handle.setAttribute('transform', `translate(${p.x} ${p.y})`);
    this.handle.setAttribute('visibility', 'visible');
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.tweens.clear();
    this.listeners.clear();
  }
}
