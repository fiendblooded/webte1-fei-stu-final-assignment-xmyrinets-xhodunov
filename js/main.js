// main.js
// Štart aplikácie: jazyk, načítanie úloh z JSON, smerovanie (#/ a #/play/<kategória>),
// registrácia service workera (PWA) a ponuka inštalácie.

import * as store from './store.js';
import { initLang, setLang, applyI18n, bindLangButtons, onLangChange, t } from './i18n.js';
import { loadPuzzles } from './puzzles.js';
import { renderHome } from './ui/home.js';
import { renderPlay } from './ui/play.js';
import { renderStats } from './ui/topbar.js';
import { toast } from './ui/dom.js';

const app = document.getElementById('app');
let data = null;
let view = null;
let installPrompt = null;

async function route() {
  if (view) await view.destroy();
  view = null;
  // #/play/<kategória> = ďalšia úloha z fronty, #/play/<kategória>/<id> = opakovanie dohranej úlohy
  const m = location.hash.match(/^#\/play\/([\w-]+)(?:\/([\w-]+))?/);
  const cat = m && data.categories.find(c => c.id === m[1]);
  if (cat) {
    view = renderPlay(app, data, cat.id, m[2] || null);
  } else {
    if (location.hash && location.hash !== '#/') history.replaceState(null, '', '#/');
    view = renderHome(app, data, { installAvailable: !!installPrompt, onInstall: install });
  }
  renderStats();
  applyI18n(app);
  window.scrollTo(0, 0);
}

async function install() {
  if (!installPrompt) return;
  installPrompt.prompt();
  const { outcome } = await installPrompt.userChoice;
  if (outcome === 'accepted') toast(t('pwa.installed'));
  installPrompt = null;
  view?.showInstall?.(false);
}

function setupPwa() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW:', err));
    });
  }
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installPrompt = e;
    view?.showInstall?.(true);
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    view?.showInstall?.(false);
  });
}

async function boot() {
  initLang(store.get().lang);
  applyI18n();
  bindLangButtons(lang => {
    setLang(lang);
    store.set({ lang });
  });
  onLangChange(() => {
    document.title = t('meta.title');
    renderStats();
    view?.onLang?.();
    applyI18n(app);
  });
  document.title = t('meta.title');
  setupPwa();

  try {
    data = await loadPuzzles();
  } catch (err) {
    console.error(err);
    app.innerHTML = `<p class="load-error">${t('error.load')}</p>`;
    return;
  }
  window.addEventListener('hashchange', route);
  await route();
}

boot();
