#!/usr/bin/env node
// tools/verify.mjs
// Kontrola data/puzzles.json hrubou silou: pre každú úlohu prejde všetky ťahy v rámci limitu
// a overí, že zoznam riešení v JSON je správny a úplný (žiadne chýbajúce ani navyše).
// Spustenie: node tools/verify.mjs   (iba pri vývoji, hra tento súbor nepotrebuje)

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { isTrueStatement, canonical } from '../js/glyphs.js';
import { compilePuzzle, movesUsed, reachable, solutionTarget } from '../js/puzzles.js';
import { ruleHolds } from '../js/rules.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const keyOf = set => [...set].sort().join(',');
const ruleOk = (raw, occ) => ruleHolds(raw.rule, raw.grid, occ);

/**
 * Nájde všetky riešenia úlohy (pre glyph aj pre free s pravidlom) skúšaním všetkých ťahov.
 * Vráti mapu: kľúč riešenia -> počet použitých ťahov.
 */
function solve(raw) {
  const pz = compilePuzzle(raw);
  const found = new Map();
  for (const st of reachable(pz)) {
    if (pz.decode) {
      const str = pz.decode(st);
      if (str && isTrueStatement(str)) found.set(canonical(str), movesUsed(pz, st));
    } else if (raw.rule && ruleOk(raw, st)) {
      found.set(keyOf(st), movesUsed(pz, st));
    }
  }
  return found;
}

/* ---------- Hlavná kontrola ---------- */
function main() {
  const data = JSON.parse(readFileSync(join(root, 'data/puzzles.json'), 'utf8'));
  let errors = 0;
  const fail = (id, msg) => { errors++; console.log(`  ✗ ${id}: ${msg}`); };
  const ids = new Set();
  const perCat = {};
  let multi = 0;

  for (const raw of data.puzzles) {
    const tag = raw.id;
    if (ids.has(tag)) fail(tag, 'duplicitné id');
    ids.add(tag);
    perCat[raw.category] = (perCat[raw.category] || 0) + 1;
    if (!data.categories.some(c => c.id === raw.category)) fail(tag, `neznáma kategória ${raw.category}`);
    for (const f of ['goal', 'hint']) {
      if (!raw[f] || !raw[f].sk || !raw[f].en) fail(tag, `chýba ${f}.sk alebo ${f}.en`);
    }
    let pz;
    try {
      pz = compilePuzzle(raw);
    } catch (e) {
      fail(tag, e.message);
      continue;
    }
    if (raw.solutions.length > 1) multi++;

    if (pz.decode) {
      if (isTrueStatement(raw.start)) fail(tag, 'štart už je pravdivý');
      const found = solve(raw);
      const listed = new Set(raw.solutions.map(canonical));
      for (const s of listed) if (!found.has(s)) fail(tag, `"${s}" nie je platné riešenie v limite ťahov`);
      for (const s of found.keys()) if (!listed.has(s)) fail(tag, `chýba riešenie "${s}"`);
      raw.solutions.forEach((s, i) => {
        const used = movesUsed(pz, solutionTarget(pz, i));
        if (used > pz.moves) fail(tag, `animácia riešenia "${s}" potrebuje ${used} ťahov`);
      });
      console.log(`${tag.padEnd(8)} ${raw.start.padEnd(12)} → ${[...found.keys()].join(' | ')}`);
    } else if (raw.rule) {
      if (ruleOk(raw, pz.start)) fail(tag, 'štart už spĺňa pravidlo');
      const found = solve(raw);
      const listed = new Set(raw.solutions.map(s => keyOf(new Set(s))));
      for (const s of listed) if (!found.has(s)) fail(tag, `riešenie {${s}} nespĺňa pravidlo`);
      for (const s of found.keys()) if (!listed.has(s)) fail(tag, `chýba riešenie {${s}}`);
      console.log(`${tag.padEnd(8)} pravidlo ${raw.rule.type}=${raw.rule.count}: ${found.size} riešení`);
    } else {
      for (const sol of pz.solutions) {
        const used = movesUsed(pz, sol);
        if (used > pz.moves) fail(tag, `riešenie potrebuje ${used} ťahov`);
      }
      console.log(`${tag.padEnd(8)} voľná úloha: ${pz.solutions.length} riešení (kontrola ťahov)`);
    }
  }

  console.log('\nKategórie:', perCat, '| spolu', data.puzzles.length, '| s viacerými riešeniami:', multi);
  for (const c of data.categories) if ((perCat[c.id] || 0) < 5) fail(c.id, 'menej ako 5 úloh');
  if (data.puzzles.length < 15) fail('sada', 'menej ako 15 úloh');
  if (!multi) fail('sada', 'žiadna úloha s viacerými riešeniami');
  console.log(errors ? `\n${errors} chýb` : '\nVšetko v poriadku ✓');
  process.exit(errors ? 1 : 0);
}

main();
