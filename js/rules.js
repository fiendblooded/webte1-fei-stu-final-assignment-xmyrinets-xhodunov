// rules.js
// Pravidlá logických úloh: počítanie štvorcov a trojuholníkov v mriežke.
// Vďaka nim hra uzná aj symetrické riešenia; tools/verify.mjs overí, že sú všetky v JSON.

/**
 * Štvorce v štvorcovej sieti (všetky veľkosti, alebo iba onlySize).
 * Vráti počet štvorcov a počet zápaliek, ktoré nie sú súčasťou žiadneho štvorca.
 */
export function countSquares(grid, occ, onlySize) {
  const used = new Set();
  let count = 0;
  for (let s = 1; s <= Math.min(grid.rows, grid.cols); s++) {
    if (onlySize && s !== onlySize) continue;
    for (let r = 0; r + s <= grid.rows; r++) {
      for (let c = 0; c + s <= grid.cols; c++) {
        // Obvod štvorca so stranou s a ľavým horným rohom v (r, c).
        const edges = [];
        for (let t = 0; t < s; t++) {
          edges.push(`h${r}.${c + t}`, `h${r + s}.${c + t}`, `v${r + t}.${c}`, `v${r + t}.${c + s}`);
        }
        if (edges.every(e => occ.has(e))) {
          count++;
          edges.forEach(e => used.add(e));
        }
      }
    }
  }
  return { count, loose: [...occ].filter(e => !used.has(e)).length };
}

/**
 * Trojuholníky (špičkou hore aj dole, všetky veľkosti) v trojuholníkovej sieti so stranou n.
 * Bod siete (i, j): j je rad odspodu, i poradie v rade. Hrany a/b/c sú pomenované v glyphs.js
 * (a = vodorovná, b = "/", c = "\"); k je veľkosť trojuholníka v zápalkách.
 */
export function countTriangles(n, occ) {
  const used = new Set();
  let count = 0;
  for (let k = 1; k <= n; k++) {
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i + j + k <= n; i++) {
        // Trojuholník špičkou hore so spodnou stranou od bodu (i, j).
        const up = [];
        for (let t = 0; t < k; t++) up.push(`a${i + t}.${j}`, `b${i}.${j + t}`, `c${i + k - 1 - t}.${j + t}`);
        if (up.every(e => occ.has(e))) { count++; up.forEach(e => used.add(e)); }
        if (j >= k) {
          // Trojuholník špičkou dole s hornou stranou od bodu (i, j).
          const down = [];
          for (let t = 0; t < k; t++) down.push(`a${i + t}.${j}`, `c${i + t}.${j - t - 1}`, `b${i + k}.${j - t - 1}`);
          if (down.every(e => occ.has(e))) { count++; down.forEach(e => used.add(e)); }
        }
      }
    }
  }
  return { count, loose: [...occ].filter(e => !used.has(e)).length };
}

/** Platí pravidlo úlohy pre dané obsadenie? (žiadna zápalka nesmie byť navyše) */
export function ruleHolds(rule, grid, occ) {
  if (rule.type === 'squares') {
    const res = countSquares(grid, occ, rule.size);
    return res.loose === 0 && res.count === rule.count;
  }
  if (rule.type === 'triangles') {
    const res = countTriangles(grid.size, occ);
    return res.loose === 0 && res.count === rule.count;
  }
  throw new Error(`neznáme pravidlo ${rule.type}`);
}
