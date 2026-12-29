// i18n.js
// Preklady: slovník kľúč -> text v js/i18n/sk.js a js/i18n/en.js.
// t('kľúč', {n: 3}) dosadí premenné {n}; množné číslo rieši objekt {one, few, many}.

import sk from './i18n/sk.js';
import en from './i18n/en.js';

const DICTS = { sk, en };

let lang = 'sk';
const listeners = new Set();

/** Prepne jazyk, preloží statické texty a upovedomí obrazovky. */
export function setLang(next) {
  if (!DICTS[next] || next === lang) return;
  lang = next;
  document.documentElement.lang = lang;
  applyI18n();
  listeners.forEach(fn => fn(lang));
}

/** Zaregistruje funkciu, ktorá sa zavolá po prepnutí jazyka (prekreslenie obrazovky). */
export function onLangChange(fn) {
  listeners.add(fn);
}

/** Tvar množného čísla: SK 1 zápalka / 2–4 zápalky / 5+ zápaliek, EN 1 match / 2+ matches. */
function plural(forms, n) {
  if (lang === 'sk') {
    if (n === 1) return forms.one;
    if (n >= 2 && n <= 4) return forms.few;
    return forms.many;
  }
  return n === 1 ? forms.one : (forms.other || forms.many);
}

/** Preloží kľúč. Chýbajúci kľúč sa vráti ako text kľúča, aby bol na stránke vidieť. */
export function t(key, vars = {}) {
  let val = DICTS[lang][key] ?? DICTS.sk[key];
  if (val === undefined) {
    console.warn('i18n: chýba kľúč', key);
    return key;
  }
  if (typeof val === 'object') val = plural(val, vars.n ?? 0);
  return val.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? vars[name] : m));
}

/** Text z JSON úlohy ({sk, en}) v aktuálnom jazyku. */
export function tx(obj) {
  if (!obj) return '';
  return obj[lang] ?? obj.sk ?? '';
}

/**
 * Preloží statické prvky stránky:
 *  data-i18n="kľúč"            -> textContent
 *  data-i18n-html="kľúč"       -> innerHTML (iba naše vlastné texty zo slovníka)
 *  data-i18n-attr="attr:kľúč;..." -> atribúty (aria-label, title, ...)
 */
export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-attr]').forEach(el => {
    for (const pair of el.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':');
      el.setAttribute(attr, t(key));
    }
  });
  root.querySelectorAll('[data-lang]').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.lang === lang));
  });
}

/** Napojí prepínače jazyka (tlačidlá s data-lang). */
export function bindLangButtons(onPick) {
  document.querySelectorAll('[data-lang]').forEach(btn => {
    btn.addEventListener('click', () => onPick(btn.dataset.lang));
  });
}

/** Úvodný jazyk: uložený, inak podľa prehliadača (slovenčina aj pre češtinu, inak angličtina). */
export function initLang(saved) {
  const guess = (navigator.language || 'sk').slice(0, 2);
  lang = DICTS[saved] ? saved : (guess === 'sk' || guess === 'cs' ? 'sk' : 'en');
  document.documentElement.lang = lang;
  return lang;
}
