// ui/home.js
// Domovská obrazovka v štýle Duolinga: kategórie ako "jednotky" s cestičkou uzlov.
// Uzol je krok v aktuálnom kole, nie konkrétna úloha. Úloha sa vyberie náhodne z fronty,
// takže poradie je stále náhodné a dohrané úlohy sa neopakujú, kým sa kolo neskončí.

import * as store from '../store.js';
import { t } from '../i18n.js';
import { esc, icon } from './dom.js';
import { isTouchDevice, sensorsSupported } from '../sensors.js';
import { glyphSvg } from './art.js';

const ZIGZAG = [0, 1, 2, 1, 0, -1, -2, -1];

/** Ozdoba na úvod: rovnica zo zápaliek (rovnaká geometria ako v hre). */
function heroArt() {
  return glyphSvg('5+3=8', { cls: 'hero-art', label: '5 + 3 = 8' });
}

function stars(n) {
  return [1, 2, 3].map(i => `<span class="${i <= n ? 'on' : ''}">${icon('star')}</span>`).join('');
}

function unitHtml(cat, index, ids) {
  const c = store.syncCategory(cat.id, ids);
  const total = c.done.length + c.queue.length;
  const resume = !!c.current && !!c.board;
  const nodes = [];
  let k = 0;

  for (const d of c.done) {
    nodes.push(`
      <li class="node is-done" style="--x:${ZIGZAG[k++ % 8]}">
        <a class="node-btn" href="#/play/${cat.id}/${d.id}" title="${esc(t('home.replay'))}" aria-label="${esc(t('home.replayAria', { n: k }))}">${icon('check')}<span class="node-replay">${icon('reset')}</span></a>
        <span class="node-stars" aria-label="${t('home.stars', { n: d.stars })}">${stars(d.stars)}</span>
      </li>`);
  }
  if (c.queue.length) {
    nodes.push(`
      <li class="node is-current" style="--x:${ZIGZAG[k++ % 8]}">
        <span class="bubble">${resume ? t('home.resume') : t('home.start')}</span>
        <a class="node-btn" href="#/play/${cat.id}" aria-label="${esc(t('home.playAria', { cat: t(`cat.${cat.id}`) }))}">${icon('match')}</a>
      </li>`);
    for (let i = 1; i < c.queue.length; i++) {
      nodes.push(`
        <li class="node is-locked" style="--x:${ZIGZAG[k++ % 8]}">
          <span class="node-btn" title="${t('home.nodeLocked')}">${icon('lock')}</span>
        </li>`);
    }
  }

  return `
    <section class="unit" data-accent="${cat.accent}" aria-labelledby="unit-${cat.id}">
      <div class="unit-head">
        <span class="unit-num">${String(index + 1).padStart(2, '0')}</span>
        <div class="unit-title">
          <h2 id="unit-${cat.id}">${t(`cat.${cat.id}`)}</h2>
          <p>${t(`cat.${cat.id}.desc`)}</p>
        </div>
        <div class="unit-meta">
          <span>${t('home.round', { n: c.round })}</span>
          <b class="mono">${c.done.length}/${total}</b>
        </div>
        <a class="unit-play" href="#/play/${cat.id}">${resume ? t('home.resume') : t('home.play')} ${icon('arrow')}</a>
      </div>
      <ol class="path" aria-label="${esc(t('home.pathAria'))}">${nodes.join('')}</ol>
    </section>`;
}

function sideHtml(installAvailable) {
  const today = store.solvedToday();
  const goal = store.DAILY_GOAL;
  const lv = store.levelOf();
  const touch = isTouchDevice() && sensorsSupported();
  return `
    <div class="card">
      <p class="card-kicker">${t('side.daily')}</p>
      <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${Math.min(today, goal)}" aria-label="${esc(t('side.daily'))}">
        <span style="width:${Math.min(100, (today / goal) * 100)}%"></span>
      </div>
      <p class="card-note mono">${Math.min(today, goal)} / ${goal} ${today >= goal ? '· ' + t('side.dailyDone') : ''}</p>
    </div>

    <div class="card">
      <p class="card-kicker">${t('side.level', { n: lv.level })}</p>
      <div class="meter meter--blue" role="progressbar" aria-valuemin="0" aria-valuemax="${lv.need}" aria-valuenow="${lv.into}" aria-label="XP">
        <span style="width:${(lv.into / lv.need) * 100}%"></span>
      </div>
      <p class="card-note mono">${lv.into} / ${lv.need} XP</p>
    </div>

    <div class="card card--how">
      <p class="card-kicker">${t('side.how')}</p>
      <ol class="how-list">
        <li>${t('side.how1')}</li>
        <li>${touch ? t('side.how2touch') : t('side.how2')}</li>
        <li>${t('side.how3')}</li>
        ${touch ? `<li>${t('side.how4touch')}</li>` : ''}
      </ol>
      <a class="link-arrow" href="navod.html">${t('side.guide')} ${icon('arrow')}</a>
    </div>

    <div class="card card--install" id="install-card" ${installAvailable ? '' : 'hidden'}>
      <p class="card-kicker">${t('side.install')}</p>
      <p class="card-note">${t('side.installText')}</p>
      <button type="button" class="btn btn-secondary btn-sm" id="install-btn">${icon('install')} ${t('side.installBtn')}</button>
    </div>`;
}

/**
 * @param {HTMLElement} app
 * @param {{categories: object[], puzzles: object[]}} data
 * @param {{installAvailable: boolean, onInstall: Function}} env
 */
export function renderHome(app, data, env) {
  document.body.classList.remove('in-play');

  function draw() {
    const units = data.categories.map((cat, i) => {
      const ids = data.puzzles.filter(p => p.category === cat.id).map(p => p.id);
      return unitHtml(cat, i, ids);
    }).join('');

    // Hlavné tlačidlo pokračuje tam, kde je rozohraná úloha, inak v prvej nedokončenej kategórii.
    const st = store.get();
    const resumeCat = data.categories.find(c => st.cats[c.id] && st.cats[c.id].board);
    const nextCat = resumeCat || data.categories.find(c => st.cats[c.id] && st.cats[c.id].done.length < (st.cats[c.id].done.length + st.cats[c.id].queue.length)) || data.categories[0];

    app.innerHTML = `
      <div class="home">
        <div class="home-main">
          <header class="hero">
            <p class="eyebrow"><span class="tag">${t('home.eyebrow')}</span><span class="mono hero-count">${t('home.count', { n: data.puzzles.length })}</span></p>
            <h1 class="hero-title">${t('home.title')}</h1>
            <p class="hero-sub">${t('home.sub')}</p>
            ${heroArt()}
            <div class="hero-cta">
              <a class="btn btn-primary" href="#/play/${nextCat.id}">${resumeCat ? t('home.ctaResume') : t('home.cta')} ${icon('arrow')}</a>
              <a class="btn btn-secondary" href="navod.html">${t('home.ctaGuide')}</a>
            </div>
          </header>
          ${units}
        </div>
        <aside class="home-side" aria-label="${esc(t('side.aria'))}">${sideHtml(env.installAvailable)}</aside>
      </div>`;

    const btn = app.querySelector('#install-btn');
    if (btn) btn.addEventListener('click', env.onInstall);
  }

  draw();
  return {
    onLang: draw,
    showInstall(on) {
      const card = app.querySelector('#install-card');
      if (card) card.hidden = !on;
    },
    destroy() {}
  };
}
