// store.js
// Trvalý stav v localStorage: jazyk, postup v kategóriách (náhodné poradie bez opakovania),
// rozohraná úloha aj s pozíciami zápaliek, XP a denný cieľ. Vďaka tomu sa po zatvorení
// prehliadača pokračuje tam, kde hráč skončil, a dohrané úlohy sa neopakujú, kým sa kolo neskončí.

const KEY = 'strike:v1';
export const DAILY_GOAL = 3;

const DEFAULT = () => ({
  lang: null,
  xp: 0,
  today: { day: null, solved: 0 },        // denný cieľ: koľko úloh bolo vyriešených dnes
  // id kategórie -> { round: číslo kola, queue: nedohrané id v náhodnom poradí,
  //                   done: [{id, stars}] dohrané v tomto kole, current: rozohraná úloha,
  //                   board: uložené pozície zápaliek rozohranej úlohy }
  cats: {},
  coachSeen: false                       // úvodná nápoveda k ovládaniu sa ukáže iba raz
});

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT(), ...JSON.parse(raw) };
  } catch (err) {
    console.warn('store: poškodené dáta, začínam odznova', err);
  }
  return DEFAULT();
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('store: nepodarilo sa uložiť', err);
  }
}

export function get() {
  return state;
}

export function set(patch) {
  Object.assign(state, patch);
  save();
}

/* ---------- Dátumy ---------- */
/** Dnešný dátum ako "RRRR-MM-DD" v miestnom čase. */
function dayKey(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function solvedToday() {
  return state.today.day === dayKey() ? state.today.solved : 0;
}

/* ---------- Úrovne ---------- */
/** Úroveň z XP: na ďalšiu úroveň treba vždy o 20 XP viac (50, 70, 90, ...). */
export function levelOf(xp = state.xp) {
  let level = 1;
  let need = 50;
  let acc = 0;
  while (xp >= acc + need) {
    acc += need;
    need += 20;
    level++;
  }
  return { level, into: xp - acc, need };
}

/* ---------- Postup v kategóriách ---------- */
function shuffle(arr) {
  // Fisher-Yates
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Zosúladí uložený postup s úlohami z JSON: nové úlohy pridá na náhodné miesto do fronty,
 * zmazané odstráni. Po dohraní všetkých úloh začne nové kolo s novým poradím.
 */
export function syncCategory(catId, ids) {
  let c = state.cats[catId];
  if (!c) {
    c = state.cats[catId] = { round: 1, queue: shuffle(ids), done: [], current: null, board: null };
  }
  const known = new Set(ids);
  c.queue = c.queue.filter(id => known.has(id));
  c.done = c.done.filter(d => known.has(d.id));
  const seen = new Set([...c.queue, ...c.done.map(d => d.id)]);
  for (const id of ids) {
    if (!seen.has(id)) c.queue.splice(Math.floor(Math.random() * (c.queue.length + 1)), 0, id);
  }
  if (c.current && !c.queue.includes(c.current)) {
    c.current = null;
    c.board = null;
  }
  if (!c.queue.length && ids.length) {
    // Kolo je dohrané: nové poradie; prvá úloha nového kola nesmie byť tá posledná.
    const lastId = c.done.length ? c.done[c.done.length - 1].id : null;
    let q = shuffle(ids);
    if (q.length > 1 && q[0] === lastId) q.push(q.shift());
    c.queue = q;
    c.done = [];
    c.round += 1;
  }
  save();
  return c;
}

/** Uložený postup v kategórii (po syncCategory). */
export function category(catId) {
  return state.cats[catId];
}

/** Úloha, ktorá sa má hrať: rozohraná, inak prvá vo fronte. */
export function currentPuzzleId(catId) {
  const c = state.cats[catId];
  if (!c) return null;
  if (!c.current) {
    c.current = c.queue[0] || null;
    c.board = null;
    save();
  }
  return c.current;
}

/** Uloží rozohranú dosku, aby sa po zatvorení prehliadača dala obnoviť. */
export function saveBoard(catId, board) {
  const c = state.cats[catId];
  if (!c) return;
  c.board = board;
  save();
}

/**
 * Úloha je dohraná (vyriešená alebo s pozretým riešením): odíde z fronty,
 * pripočíta sa XP a denný cieľ. Vráti zhrnutie pre obrazovku úspechu.
 */
export function completePuzzle(catId, id, { stars, xp }) {
  const c = state.cats[catId];
  c.queue = c.queue.filter(q => q !== id);
  c.done.push({ id, stars });
  c.current = null;
  c.board = null;

  const before = levelOf().level;
  const today = dayKey();
  if (stars > 0) {
    state.xp += xp;
    if (state.today.day !== today) state.today = { day: today, solved: 0 };
    state.today.solved += 1;
  }
  save();
  return {
    roundDone: c.queue.length === 0,
    levelUp: levelOf().level > before
  };
}

/** Dá sa úloha prehrať znova? Iba už dohraná úloha z aktuálneho kola (poradie fronty sa nemení). */
export function isReplayable(catId, id) {
  const c = state.cats[catId];
  return !!c && c.done.some(d => d.id === id);
}

/** Opakované hranie: ak hráč získal viac hviezdičiek ako predtým, zapíšu sa. XP sa nepridáva. */
export function improveStars(catId, id, stars) {
  const d = state.cats[catId]?.done.find(x => x.id === id);
  if (!d || stars <= d.stars) return false;
  d.stars = stars;
  save();
  return true;
}
