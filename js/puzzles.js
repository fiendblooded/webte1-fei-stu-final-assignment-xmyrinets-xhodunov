// puzzles.js
// Načítanie data/puzzles.json a preklad úlohy na model pre hru:
// zoznam slotov, štartová množina, množiny riešení a hranice dosky.

import { L, inferCells, layoutGlyphs, encodeGlyphs, decodeGlyphs, gridSlots, freeSlots, isTrueStatement, canonical } from './glyphs.js';
import { ruleHolds } from './rules.js';

// move = presuň `moves` zápaliek, remove = odober presne `moves` zápaliek (do odkladacej plochy)
const MODES = ['move', 'remove'];

/** Preloží jednu úlohu z JSON do modelu. Pri chybe v dátach vyhodí výnimku s id úlohy. */
export function compilePuzzle(p) {
  try {
    return compile(p);
  } catch (err) {
    throw new Error(`Úloha ${p.id}: ${err.message}`);
  }
}

function compile(p) {
  if (!p.id || !p.category) throw new Error('chýba id alebo kategória');
  if (!MODES.includes(p.mode)) throw new Error(`neznámy režim "${p.mode}"`);
  if (!Array.isArray(p.solutions) || !p.solutions.length) throw new Error('chýbajú riešenia');

  let slots;
  let start;
  let solutions;
  let decode = null;

  if (p.layout === 'glyph') {
    const strings = [p.start, ...p.solutions];
    const types = inferCells(strings);
    const lay = layoutGlyphs(types, strings);
    slots = lay.slots;
    start = encodeGlyphs(types, lay.cells, p.start);
    solutions = p.solutions.map(s => encodeGlyphs(types, lay.cells, s));
    decode = occ => decodeGlyphs(types, occ);
  } else if (p.layout === 'free') {
    if (!p.grid) throw new Error('chýba grid');
    slots = freeSlots(gridSlots(p.grid));
    const ids = new Set(slots.map(s => s.id));
    const check = list => {
      for (const id of list) if (!ids.has(id)) throw new Error(`neznámy slot "${id}"`);
      return new Set(list);
    };
    start = check(p.start);
    solutions = p.solutions.map(check);
  } else {
    throw new Error(`neznámy layout "${p.layout}"`);
  }

  const expected = p.mode === 'move' ? start.size : start.size - p.moves;
  for (const sol of solutions) {
    if (sol.size !== expected) throw new Error(`riešenie má ${sol.size} zápaliek, čaká sa ${expected}`);
  }

  const bySlot = new Map(slots.map(s => [s.id, s]));
  return {
    id: p.id,
    category: p.category,
    mode: p.mode,
    moves: p.moves,
    rotationStep: p.rotationStep || 45,
    goal: p.goal,
    hint: p.hint,
    slots,
    bySlot,
    start,
    solutions,
    decode,       // iba pri výrazoch: obsadenie -> text, napr. "8-4=4"

    rule: p.rule || null,
    grid: p.grid || null,
    decor: (p.decor || []).map(d => ({ ...d, x: d.x * L, y: d.y * L })),
    bounds: boundsOf(slots, p.decor || [])
  };
}

function boundsOf(slots, decor) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const s of slots) {
    const dx = Math.abs(Math.cos(s.a * Math.PI / 180)) * s.len / 2;
    const dy = Math.abs(Math.sin(s.a * Math.PI / 180)) * s.len / 2;
    x0 = Math.min(x0, s.x - dx); x1 = Math.max(x1, s.x + dx);
    y0 = Math.min(y0, s.y - dy); y1 = Math.max(y1, s.y + dy);
  }
  for (const d of decor) {
    x0 = Math.min(x0, d.x * L - 20); x1 = Math.max(x1, d.x * L + 20);
    y0 = Math.min(y0, d.y * L - 20); y1 = Math.max(y1, d.y * L + 20);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Koľko zápaliek už hráč premiestnil: počet štartových slotov, ktoré sú teraz prázdne.
 * Zápalka vrátená na pôvodné miesto sa teda nepočíta.
 */
export function movesUsed(puzzle, occupied) {
  let n = 0;
  for (const id of puzzle.start) if (!occupied.has(id)) n++;
  return n;
}

/** Zodpovedá obsadenie presne niektorému riešeniu z JSON? Vráti jeho index alebo -1. */
export function matchSolution(puzzle, occupied) {
  return puzzle.solutions.findIndex(sol => sol.size === occupied.size && [...sol].every(id => occupied.has(id)));
}

/** Je počet ťahov v poriadku? Presun: 1 až moves, odobratie: presne moves. */
export function movesOk(puzzle, occupied) {
  const used = movesUsed(puzzle, occupied);
  return puzzle.mode === 'move' ? used >= 1 && used <= puzzle.moves : used === puzzle.moves;
}

/**
 * Je úloha vyriešená?
 *  - výraz: pravdivá rovnica/nerovnica v limite ťahov (zhoduje sa s riešeniami v JSON, overuje verify.mjs)
 *  - logická s pravidlom: pravidlo platí v limite ťahov
 *  - inak: presná zhoda s niektorým riešením
 */
export function isSolved(puzzle, occupied, looseOnBoard = 0) {
  if (!movesOk(puzzle, occupied)) return false;
  if (puzzle.mode === 'move' && looseOnBoard > 0) return false;
  if (puzzle.decode) {
    const str = puzzle.decode(occupied);
    return !!str && isTrueStatement(str);
  }
  if (puzzle.rule) return ruleHolds(puzzle.rule, puzzle.grid, occupied);
  return matchSolution(puzzle, occupied) >= 0;
}

/** Všetky k-prvkové výbery z poľa (generátor, aby sa nemuseli držať v pamäti naraz). */
function* combos(arr, k, from = 0, acc = []) {
  if (acc.length === k) { yield acc; return; }
  for (let i = from; i <= arr.length - (k - acc.length); i++) {
    acc.push(arr[i]);
    yield* combos(arr, k, i + 1, acc);
    acc.pop();
  }
}

/** Všetky stavy dosiahnuteľné v limite ťahov (presun: 1..k zápaliek, odobratie: presne k). */
export function* reachable(pz) {
  const occ = [...pz.start];
  const empty = pz.slots.map(s => s.id).filter(id => !pz.start.has(id));
  const k = pz.moves;
  if (pz.mode === 'move') {
    for (let r = 1; r <= k; r++) {
      for (const rem of combos(occ, r)) {
        const kept = occ.filter(id => !rem.includes(id));
        for (const add of combos(empty, r)) yield new Set([...kept, ...add]);
      }
    }
  } else {
    for (const rem of combos(occ, k)) yield new Set(occ.filter(id => !rem.includes(id)));
  }
}

/**
 * Cieľové obsadenie pre "Zobraziť riešenie": riešenie z JSON s najmenším počtom presunov.
 * Pri výrazoch sa hľadá stav s rovnakým kanonickým zápisom (napr. "=" z jednej zápalky navyše),
 * aby animácia presunula naozaj len toľko zápaliek, koľko úloha dovoľuje.
 */
export function solutionTarget(puzzle, index = 0) {
  if (!puzzle.decode) return puzzle.solutions[index];
  const want = canonical(puzzle.decode(puzzle.solutions[index]) || '');
  let best = puzzle.solutions[index];
  let bestMoves = movesUsed(puzzle, best);
  for (const st of reachable(puzzle)) {
    const str = puzzle.decode(st);
    if (str && canonical(str) === want) {
      const m = movesUsed(puzzle, st);
      if (m < bestMoves) { best = st; bestMoves = m; }
    }
  }
  return best;
}

let cache = null;

/** Načíta a preloží celú sadu úloh. Chybná úloha sa preskočí a vypíše do konzoly. */
export async function loadPuzzles(url = 'data/puzzles.json') {
  if (cache) return cache;
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const puzzles = [];
  for (const p of data.puzzles) {
    try {
      puzzles.push(compilePuzzle(p));
    } catch (err) {
      console.error(err);
    }
  }
  cache = { categories: data.categories, puzzles, byId: new Map(puzzles.map(p => [p.id, p])) };
  return cache;
}
