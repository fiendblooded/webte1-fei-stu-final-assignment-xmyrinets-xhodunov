// glyphs.js
// Geometria zápaliek: kde môžu ležať (sloty) pre číslice, operátory, rímske číslice
// a voľné mriežky, a spätné čítanie stavu dosky ako textu ("6+4=4").
// Modul je čistý (bez DOM), takže ho používa hra aj nástroj tools/verify.mjs.

/** Dĺžka jednej zápalky v jednotkách SVG. Všetka geometria je od nej odvodená. */
export const L = 100;

const D45 = L * Math.SQRT1_2 / 2;            // polovičný priemet 45° zápalky
const R_ANG = 22.5 * Math.PI / 180;           // sklon ťahov V a X od zvislice
const R_DX = (L / 2) * Math.sin(R_ANG);
const R_DY = (L / 2) * Math.cos(R_ANG);
const EQ_GAP = 17;                             // polovičná medzera medzi čiarami "="

/**
 * Slot = jedno miesto, kam sa dá položiť zápalka.
 * Zadáva sa dvoma koncami: [hx, hy] je koniec s hlavičkou, [tx, ty] je koniec bez nej.
 */
function seg(id, hx, hy, tx, ty) {
  return {
    id,
    x: (hx + tx) / 2,
    y: (hy + ty) / 2,
    a: Math.atan2(hy - ty, hx - tx) * 180 / Math.PI,
    len: Math.hypot(hx - tx, hy - ty)
  };
}

/* ---------- Číslice (sedemsegmentovka) ----------
 *   aaa
 *  f   b
 *   ggg
 *  e   c
 *   ddd
 * Bunka má šírku L a výšku 2L, zvislý stred je y = 0.
 */
const DIGIT_SEGS = [
  seg('a', 0, -L, L, -L),
  seg('b', L, -L, L, 0),
  seg('c', L, L, L, 0),
  seg('d', L, L, 0, L),
  seg('e', 0, L, 0, 0),
  seg('f', 0, -L, 0, 0),
  seg('g', L, 0, 0, 0)
];

const DIGITS = {
  0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg',
  5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg'
};

/* ---------- Operátory a relácie ----------
 * Bunka má šírku L. "+" vznikne z dvoch zápaliek uložených krížom cez seba
 * (m vodorovne a v zvislo v rovnakom strede), čo zadanie výslovne vyžaduje.
 */
const OC = L / 2;                                      // vodorovný stred bunky
const OP_SEGS = [
  seg('m', L, 0, 0, 0),                               // mínus / vodorovná časť plus
  seg('v', OC, -L / 2, OC, L / 2),                    // zvislá časť plus
  seg('e1', L, -EQ_GAP, 0, -EQ_GAP),                  // horná čiara "="
  seg('e2', L, EQ_GAP, 0, EQ_GAP),                    // dolná čiara "="
  seg('x1', OC + D45, D45, OC - D45, -D45),           // "\" krát
  seg('x2', OC + D45, -D45, OC - D45, D45),           // "/" krát
  seg('lu', OC + D45, -2 * D45, OC - D45, 0),         // "<" horný ťah
  seg('ll', OC + D45, 2 * D45, OC - D45, 0),          // "<" dolný ťah
  seg('gu', OC - D45, -2 * D45, OC + D45, 0),         // ">" horný ťah
  seg('gl', OC - D45, 2 * D45, OC + D45, 0)           // ">" dolný ťah
];

const OPS = {
  ' ': '', '-': 'm', '+': 'm v', '×': 'x1 x2', '=': 'e1 e2', '<': 'll lu', '>': 'gl gu'
};

/* ---------- Rímske číslice ----------
 * Bunka má výšku L (y od -L/2 po L/2). Ťahy V a X sú sklonené o 22,5°.
 */
const ROMAN_WIDE = 0.95 * L;
const ROMAN_NARROW = 0.36 * L;

function romanSegs(w, wide) {
  const c = w / 2;
  const out = [seg('i', c, -L / 2, c, L / 2)];
  if (wide) {
    out.push(
      seg('vl', c - 2 * R_DX, -R_DY, c, R_DY),
      seg('vr', c + 2 * R_DX, -R_DY, c, R_DY),
      seg('xa', c - R_DX, -R_DY, c + R_DX, R_DY),
      seg('xb', c + R_DX, -R_DY, c - R_DX, R_DY)
    );
  }
  return out;
}

const ROMAN = { ' ': '', I: 'i', V: 'vl vr', X: 'xa xb' };

/* ---------- Typy buniek ---------- */
const CHAR_TYPE = {};
for (const ch of Object.keys(DIGITS)) CHAR_TYPE[ch] = 'digit';
for (const ch of Object.keys(OPS)) if (ch !== ' ') CHAR_TYPE[ch] = 'op';
for (const ch of Object.keys(ROMAN)) if (ch !== ' ') CHAR_TYPE[ch] = 'roman';

const CELL_CODES = { digit: DIGITS, op: OPS, roman: ROMAN };

// Medzery medzi bunkami, aby výraz vyzeral ako na papieri.
const GAP = { digit: 0.42 * L, op: 0.3 * L, roman: 0.12 * L };

function key(segs) {
  return segs.slice().sort().join(' ');
}

// Spätné vyhľadávanie: zoradená množina segmentov -> znak.
const DECODE = {};
for (const [type, map] of Object.entries(CELL_CODES)) {
  DECODE[type] = {};
  for (const ch of Object.keys(map)) {
    DECODE[type][key(segList(type, ch))] = ch;
  }
}

// Ako na papieri: jedna čiara z "=" je mínus a mínus s ďalšou čiarou nad/pod ním je "=".
// Plus s vodorovnou čiarou mierne mimo stredu (v slote čiary "=") stále vyzerá ako plus.
Object.assign(DECODE.op, { e1: '-', e2: '-', 'e1 m': '=', 'e2 m': '=', 'e1 v': '+', 'e2 v': '+' });

function segList(type, ch) {
  const code = CELL_CODES[type][ch];
  if (code === undefined) return null;
  if (type === 'digit') return code.split('');
  return code ? code.split(' ') : [];
}

/**
 * Určí typ každej bunky (číslica / operátor / rímska) zo všetkých reťazcov úlohy
 * (štart aj riešenia). Bunka nesmie byť prázdna vo všetkých reťazcoch naraz.
 */
export function inferCells(strings) {
  const n = strings[0].length;
  for (const s of strings) {
    if (s.length !== n) throw new Error(`Všetky reťazce musia mať rovnakú dĺžku: "${s}"`);
  }
  const types = [];
  for (let i = 0; i < n; i++) {
    let t = null;
    for (const s of strings) {
      const ct = CHAR_TYPE[s[i]];
      if (!ct) {
        if (s[i] !== ' ') throw new Error(`Neznámy znak "${s[i]}" v "${s}"`);
        continue;
      }
      if (t && t !== ct) throw new Error(`Bunka ${i} mení typ (${t}/${ct})`);
      t = ct;
    }
    if (!t) throw new Error(`Bunka ${i} je vo všetkých reťazcoch prázdna`);
    types.push(t);
  }
  return types;
}

/**
 * Rozloží bunky vedľa seba a vráti všetky sloty s globálnymi súradnicami.
 * Id slotu je "<index bunky>.<segment>", napr. "0.a" alebo "1.v".
 */
export function layoutGlyphs(types, strings) {
  const slots = [];
  const cells = [];
  let x = 0;
  types.forEach((type, i) => {
    let segs;
    let w;
    if (type === 'digit') {
      segs = DIGIT_SEGS; w = L;
    } else if (type === 'op') {
      segs = OP_SEGS; w = L;
    } else {
      // Široká rímska bunka (má aj ťahy V a X) je len tam, kde sa V alebo X niekedy objaví;
      // bunka, kde je vždy iba I alebo nič, je úzka, aby "VIII" vyzeralo ako na papieri.
      const isWide = strings.some(s => s[i] === 'V' || s[i] === 'X');
      w = isWide ? ROMAN_WIDE : ROMAN_NARROW;
      segs = romanSegs(w, isWide);
    }
    if (i > 0) x += Math.max(GAP[type], GAP[types[i - 1]]);
    cells.push({ type, x, w, segs: segs.map(s => s.id) });
    for (const s of segs) {
      slots.push({ ...s, id: `${i}.${s.id}`, x: s.x + x, cell: i });
    }
    x += w;
  });
  return { slots, cells, width: x };
}

/** Reťazec -> množina obsadených slotov. */
export function encodeGlyphs(types, cells, str) {
  const set = new Set();
  [...str].forEach((ch, i) => {
    const list = segList(types[i], ch);
    if (!list) throw new Error(`Znak "${ch}" nepatrí do bunky typu ${types[i]}`);
    for (const s of list) {
      if (!cells[i].segs.includes(s)) throw new Error(`Bunka ${i} nemá segment ${s} pre "${ch}"`);
      set.add(`${i}.${s}`);
    }
  });
  return set;
}

/** Množina obsadených slotov -> reťazec, alebo null ak niektorá bunka nie je platný znak. */
export function decodeGlyphs(types, occupied) {
  const per = types.map(() => []);
  for (const id of occupied) {
    const dot = id.indexOf('.');
    per[+id.slice(0, dot)].push(id.slice(dot + 1));
  }
  let out = '';
  for (let i = 0; i < types.length; i++) {
    const ch = DECODE[types[i]][key(per[i])];
    if (ch === undefined) return null;
    out += ch;
  }
  return out;
}

/* ---------- Vyhodnotenie výrazu ---------- */
const ROMAN_RE = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
const ROMAN_VAL = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

function romanToInt(s) {
  if (!s || !ROMAN_RE.test(s)) return null;
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN_VAL[s[i]];
    const next = ROMAN_VAL[s[i + 1]] || 0;
    total += v < next ? -v : v;
  }
  return total;
}

function numberValue(tok) {
  if (/^\d+$/.test(tok)) {
    if (tok.length > 1 && tok[0] === '0') return null;   // žiadne úvodné nuly
    return Number(tok);
  }
  return romanToInt(tok);
}

/**
 * Kanonický tvar výrazu: medzery (prázdne bunky) sa vynechajú, okrem medzery medzi dvoma
 * arabskými číslicami, ktorá číslo rozdelí. "VI I" teda číta ako VII, rovnako ako človek.
 */
export function canonical(str) {
  return str.replace(/ +/g, (gap, at) => {
    const before = str[at - 1];
    const after = str[at + gap.length];
    return /\d/.test(before) && /\d/.test(after) ? gap : '';
  });
}

/**
 * Je reťazec pravdivá rovnica/nerovnica? Medzera medzi číslicami oddeľuje, takže "1 1" nie je 11.
 * Podporuje + - × (násobenie má prednosť) a reťazenie relácií (= < >).
 */
export function isTrueStatement(raw) {
  const str = canonical(raw);
  const tokens = [];
  let num = '';
  let lastWasSpace = false;
  for (const ch of str) {
    if (/[0-9IVX]/.test(ch)) {
      if (num && lastWasSpace) return false;
      num += ch;
    } else {
      if (num) { tokens.push({ t: 'n', v: num }); num = ''; }
      if (ch !== ' ') tokens.push({ t: 'o', v: ch });
    }
    lastWasSpace = ch === ' ';
  }
  if (num) tokens.push({ t: 'n', v: num });
  if (!tokens.length) return false;

  // Striedanie číslo / operátor, začína aj končí číslom.
  for (let i = 0; i < tokens.length; i++) {
    if ((i % 2 === 0) !== (tokens[i].t === 'n')) return false;
  }
  if (tokens[tokens.length - 1].t !== 'n') return false;

  const sides = [[]];
  const rels = [];
  for (const tk of tokens) {
    if (tk.t === 'o' && '=<>'.includes(tk.v)) {
      rels.push(tk.v);
      sides.push([]);
    } else {
      sides[sides.length - 1].push(tk);
    }
  }
  if (!rels.length) return false;

  const values = [];
  for (const side of sides) {
    const v = evalSide(side);
    if (v === null) return false;
    values.push(v);
  }
  return rels.every((r, i) => {
    const a = values[i];
    const b = values[i + 1];
    return r === '=' ? a === b : r === '<' ? a < b : a > b;
  });
}

function evalSide(tokens) {
  // Najprv násobenie, potom sčítanie a odčítanie zľava doprava.
  const terms = [];
  const signs = [];
  let cur = numberValue(tokens[0].v);
  if (cur === null) return null;
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i].v;
    const n = numberValue(tokens[i + 1].v);
    if (n === null) return null;
    if (op === '×') {
      cur *= n;
    } else {
      terms.push(cur);
      signs.push(op);
      cur = n;
    }
  }
  terms.push(cur);
  let total = terms[0];
  for (let i = 0; i < signs.length; i++) {
    total = signs[i] === '+' ? total + terms[i + 1] : total - terms[i + 1];
  }
  return total;
}

/* ---------- Voľné mriežky pre logické úlohy ---------- */
const H3 = Math.sqrt(3) / 2;

/**
 * Generátor slotov mriežky. Súradnice sú v násobkoch L.
 *  square: hrany štvorcovej siete cols × rows, id "h<r>.<c>" a "v<r>.<c>"
 *  tri:    hrany trojuholníkovej siete so stranou size, id "a|b|c<i>.<j>"
 *  lines:  vodorovné a zvislé zápalky na jemnej mriežke (napr. pohár s čerešňou)
 *  diag:   šikmé zápalky pod 45° (napr. rybka)
 */
export function gridSlots(grid) {
  const out = {};
  if (grid.type === 'square') {
    for (let r = 0; r <= grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) out[`h${r}.${c}`] = [c + 1, r, c, r];
    }
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c <= grid.cols; c++) out[`v${r}.${c}`] = [c, r, c, r + 1];
    }
  } else if (grid.type === 'tri') {
    const n = grid.size;
    const P = (i, j) => [i + j / 2, (n - j) * H3];
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i + j <= n; i++) {
        if (i + j + 1 <= n) {
          out[`a${i}.${j}`] = [...P(i + 1, j), ...P(i, j)];         // vodorovná
          out[`b${i}.${j}`] = [...P(i, j + 1), ...P(i, j)];         // "/"
          out[`c${i}.${j}`] = [...P(i, j + 1), ...P(i + 1, j)];     // "\"
        }
      }
    }
  } else if (grid.type === 'lines') {
    // Všetky vodorovné a zvislé zápalky s koncami na mriežke s krokom step (napr. 0,5).
    const st = grid.step || 0.5;
    const fmt = v => +v.toFixed(3);
    for (let x = grid.x[0]; x <= grid.x[1] + 1e-9; x += st) {
      for (let y = grid.y[0]; y <= grid.y[1] + 1e-9; y += st) {
        if (x + 1 <= grid.x[1] + 1e-9) out[`H${fmt(x)}_${fmt(y)}`] = [x + 1, y, x, y];
        if (y + 1 <= grid.y[1] + 1e-9) out[`V${fmt(x)}_${fmt(y)}`] = [x, y, x, y + 1];
      }
    }
  } else if (grid.type === 'diag') {
    // Šikmé zápalky (45°) medzi bodmi (i, j) s párnym i + j; dĺžka jednej je L.
    const k = Math.SQRT1_2;
    for (let i = 0; i < grid.cols; i++) {
      for (let j = 0; j <= grid.rows; j++) {
        if ((i + j) % 2) continue;
        if (j + 1 <= grid.rows) out[`p${i}.${j}`] = [(i + 1) * k, (j + 1) * k, i * k, j * k];   // "\"
        if (j - 1 >= 0) out[`q${i}.${j}`] = [(i + 1) * k, (j - 1) * k, i * k, j * k];          // "/"
      }
    }
  }
  return out;
}

/** Explicitné sloty {id: [hx,hy,tx,ty]} v násobkoch L -> pole slotov. */
export function freeSlots(map) {
  return Object.entries(map).map(([id, p]) => seg(id, p[0] * L, p[1] * L, p[2] * L, p[3] * L));
}
