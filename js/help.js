// help.js
// Stránka s návodom (navod.html): preklady, obrázky zo zápaliek, tlač a service worker.

import * as store from './store.js';
import { initLang, setLang, applyI18n, bindLangButtons, onLangChange, t } from './i18n.js';
import { glyphSvg } from './ui/art.js';

function figures() {
  // Znamienka: mínus, plus (dve zápalky krížom cez seba), krát
  document.getElementById('fig-plus').innerHTML = `
    <div class="fig-signs">
      <div>${glyphSvg('-', { label: '−', tight: true })}<span class="mono">${t('help.fig.minus')}</span></div>
      <div>${glyphSvg('+', { label: '+', mark: ['0.v'], tight: true })}<span class="mono">${t('help.fig.plus')}</span></div>
      <div>${glyphSvg('×', { label: '×', tight: true })}<span class="mono">${t('help.fig.times')}</span></div>
    </div>
    <figcaption>${t('help.fig.caption')}</figcaption>`;

  // Príklad 6+4=4 -> 8-4=4: zvislá zápalka z plus doplní 6 na 8.
  document.getElementById('fig-example').innerHTML = `
    <figure class="help-step">
      <span class="step-n mono">01</span>
      ${glyphSvg('6+4=4', { label: '6 + 4 = 4', mark: ['1.v'] })}
      <figcaption>${t('help.step1')}</figcaption>
    </figure>
    <figure class="help-step">
      <span class="step-n mono">02</span>
      ${glyphSvg('8-4=4', { label: '8 − 4 = 4', mark: ['0.b'], ghost: ['1.v'] })}
      <figcaption>${t('help.step2')}</figcaption>
    </figure>
    <figure class="help-step">
      <span class="step-n mono">03</span>
      ${glyphSvg('0+4=4', { label: '0 + 4 = 4', mark: ['0.b'], ghost: ['0.g'] })}
      <figcaption>${t('help.step3')}</figcaption>
    </figure>`;
}

function boot() {
  initLang(store.get().lang);
  applyI18n();
  document.title = `${t('help.title')} · STRIKE`;
  figures();
  bindLangButtons(lang => {
    setLang(lang);
    store.set({ lang });
  });
  onLangChange(() => {
    document.title = `${t('help.title')} · STRIKE`;
    document.querySelector('.toc').setAttribute('aria-label', t('help.toc'));
    figures();
  });
  document.querySelector('.toc').setAttribute('aria-label', t('help.toc'));
  document.getElementById('print-btn').addEventListener('click', () => window.print());
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

boot();
