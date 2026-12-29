// drag.js
// Drag and drop zápaliek cez Pointer Events: jeden kód pre myš, prst aj pero.
//  - ťahanie: zápalka ide za kurzorom/prstom, duch ukáže slot, kam sa prichytí
//  - ťuknutie: výber zápalky (zobrazí sa tlačidlo otočenia)
//  - dvojklik / dvojité ťuknutie, koliesko myši, klávesa R, druhý prst: otočenie
//  - klávesnica: Tab na zápalku, šípky posun, R/Shift+R otočenie, Enter pustiť, Esc zrušiť

const TAP_MAX_MS = 660;   // dlhšie podržanie bez pohybu už nie je ťuknutie
const DOUBLE_MS = 320;    // dve ťuknutia do tohto času = dvojité ťuknutie (otočenie)
const DRAG_PX = 5;        // o koľko pixelov sa musí prst pohnúť, aby to bolo ťahanie
const HALF_STICK = 46;    // polovica dĺžky drievka zápalky (board.js)

/**
 * @param {import('./board.js').Board} board
 * @param {import('./game.js').Game} game
 * @param {{onInteract?: Function}} hooks
 */
export function attachDrag(board, game, hooks = {}) {
  const svg = board.svg;
  let drag = null;           // aktuálne ťahanie
  let lastTap = { id: null, time: 0 };
  let wheelLock = 0;

  /** Ukáže ducha slotu, kam by zápalka m zapadla (zelený), alebo slot so zlým uhlom (červený). */
  const updateGhost = m => {
    const target = game.snapTarget(m);
    board.showGhost(target && target.slot, target && target.ok);
  };

  /** Vzdialenosť bodu od osi zápalky (úsečka so stredom v m.x, m.y). */
  const distToMatch = (m, p) => {
    const rad = m.a * Math.PI / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    const along = Math.max(-HALF_STICK, Math.min(HALF_STICK, dx * ux + dy * uy));
    return Math.hypot(dx - along * ux, dy - along * uy);
  };

  /**
   * Zápalka pod prstom/kurzorom: tá, ktorej os je najbližšie. Pri tesne uložených zápalkách
   * (napr. "=" alebo "×") sa tak chytí tá, na ktorú hráč naozaj ukazuje, nie tá navrchu.
   */
  const pickMatch = e => {
    const p = board.toBoard(e.clientX, e.clientY);
    const limit = Math.max(24, 16 * board.unitsPerPixel());
    let best = null;
    let bd = Infinity;
    for (const m of game.matches) {
      const d = distToMatch(m, p);
      if (d < bd) { bd = d; best = m; }
    }
    if (best && bd <= limit) return best;
    return matchFrom(e.target);
  };

  const matchFrom = target => {
    const g = target.closest && target.closest('.match');
    return g ? game.byId(g.dataset.id) : null;
  };

  function onDown(e) {
    if (game.locked) return;
    if (e.target.closest('.rot-handle')) {
      e.preventDefault();
      game.rotate(game.selected, 1);
      return;
    }
    // Druhý prst počas ťahania otočí ťahanú zápalku.
    if (drag && e.pointerId !== drag.pointerId) {
      game.rotate(drag.m, 1, { dragging: drag.moved });
      if (drag.moved) updateGhost(drag.m);
      return;
    }
    const m = pickMatch(e);
    if (!m) {
      if (e.button === 0 || e.pointerType !== 'mouse') game.select(null);
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const p = board.toBoard(e.clientX, e.clientY);
    drag = {
      m,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offX: m.x - p.x,
      offY: m.y - p.y,
      t0: performance.now(),
      moved: false
    };
    svg.setPointerCapture(e.pointerId);
    hooks.onInteract?.();
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    if (!drag.moved && dist < DRAG_PX) return;
    if (!drag.moved) {
      drag.moved = true;
      game.select(null);
      game.lift(drag.m);
      board.setState(drag.m.id, 'is-dragging', true);
      // Ťahaná zápalka je navrchu.
      const node = board.nodes.get(drag.m.id);
      node.parentNode.appendChild(node);
    }
    const p = board.toBoard(e.clientX, e.clientY);
    board.moveNow(drag.m, p.x + drag.offX, p.y + drag.offY);
    updateGhost(drag.m);
  }

  function onUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    board.setState(d.m.id, 'is-dragging', false);

    if (d.moved) {
      game.drop(d.m);
      return;
    }
    // Ťuknutie bez pohybu: výber, druhé rýchle ťuknutie otočí.
    const now = performance.now();
    if (now - d.t0 < TAP_MAX_MS) {
      if (lastTap.id === d.m.id && now - lastTap.time < DOUBLE_MS) {
        game.rotate(d.m, 1);
        lastTap = { id: null, time: 0 };
      } else {
        lastTap = { id: d.m.id, time: now };
        game.select(d.m);
      }
    }
  }

  function onCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    board.setState(d.m.id, 'is-dragging', false);
    if (d.moved) game.drop(d.m);
  }

  function onWheel(e) {
    const m = drag ? drag.m : matchFrom(e.target) || game.selected;
    if (!m || game.locked) return;
    e.preventDefault();
    const now = performance.now();
    if (now - wheelLock < 140) return;      // jeden "cvak" kolieska = jeden krok
    wheelLock = now;
    game.rotate(m, e.deltaY > 0 ? 1 : -1, { dragging: !!(drag && drag.moved) });
    if (drag && drag.moved) updateGhost(m);
  }

  function onKey(e) {
    const m = matchFrom(e.target);
    if (!m || game.locked) return;
    const step = e.shiftKey ? 50 : 10;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      if (m.slot) game.lift(m);
      const [dx, dy] = moves[e.key];
      const p = board.clamp(m.x + dx, m.y + dy);
      board.moveNow(m, p.x, p.y);
      updateGhost(m);
      game.select(m);
      m.keyMoved = true;
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      game.rotate(m, e.shiftKey ? -1 : 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (m.keyMoved) {
        m.keyMoved = false;
        game.drop(m);
      }
      game.select(m);
    } else if (e.key === 'Escape') {
      game.select(null);
      board.showGhost(null);
    }
  }

  // Klávesa R počas ťahania myšou otočí ťahanú zápalku (Shift+R opačne).
  function onDocKey(e) {
    if (!drag || game.locked) return;
    if (e.key !== 'r' && e.key !== 'R') return;
    e.preventDefault();
    e.stopPropagation();
    game.rotate(drag.m, e.shiftKey ? -1 : 1, { dragging: drag.moved });
    if (drag.moved) updateGhost(drag.m);
  }

  function onFocus(e) {
    const m = matchFrom(e.target);
    if (m && !game.locked) game.select(m);
  }

  function onBlur(e) {
    const m = matchFrom(e.target);
    if (m && m.keyMoved) {
      m.keyMoved = false;
      game.drop(m);
    }
  }

  function onDbl(e) {
    // Dvojklik myšou rieši už onUp (dve ťuknutia); tu iba zabránime označeniu textu.
    e.preventDefault();
  }

  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onCancel);
  svg.addEventListener('wheel', onWheel, { passive: false });
  svg.addEventListener('keydown', onKey);
  svg.addEventListener('focusin', onFocus);
  svg.addEventListener('focusout', onBlur);
  svg.addEventListener('dblclick', onDbl);
  document.addEventListener('keydown', onDocKey, true);

  return () => {
    svg.removeEventListener('pointerdown', onDown);
    svg.removeEventListener('pointermove', onMove);
    svg.removeEventListener('pointerup', onUp);
    svg.removeEventListener('pointercancel', onCancel);
    svg.removeEventListener('wheel', onWheel);
    svg.removeEventListener('keydown', onKey);
    svg.removeEventListener('focusin', onFocus);
    svg.removeEventListener('focusout', onBlur);
    svg.removeEventListener('dblclick', onDbl);
    document.removeEventListener('keydown', onDocKey, true);
  };
}
