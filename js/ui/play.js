// ui/play.js
// Obrazovka hrania: zadanie, plocha so zápalkami, nápoveda, reset, riešenie, videozáznam,
// senzory mobilu a spodný panel s výsledkom (v štýle Duolinga).

import * as store from '../store.js';
import { t, tx } from '../i18n.js';
import { esc, icon, toast, ACCENT_HEX } from './dom.js';
import { Board } from '../board.js';
import { Game } from '../game.js';
import { attachDrag } from '../drag.js';
import { Recorder, recordingSupported, formatTime } from '../recorder.js';
import { isTouchDevice, sensorsSupported, permissionGranted, requestPermission, startSensors } from '../sensors.js';
import { renderStats } from './topbar.js';

const XP_CLEAN = 20;   // XP za vyriešenie bez nápovedy (3 hviezdičky)
const XP_HINT = 10;    // XP za vyriešenie s nápovedou (2 hviezdičky); pozreté riešenie = 0

const wait = ms => new Promise(r => setTimeout(r, ms));

/**
 * @param {HTMLElement} app
 * @param {{categories: object[], puzzles: object[], byId: Map}} data
 * @param {string} catId
 * @param {string|null} replayId  id už dohranej úlohy, ak ju hráč hrá znova
 */
export function renderPlay(app, data, catId, replayId = null) {
  document.body.classList.add('in-play');
  const cat = data.categories.find(c => c.id === catId);
  const ids = data.puzzles.filter(p => p.category === catId).map(p => p.id);
  store.syncCategory(catId, ids);

  let game = null;
  let board = null;
  let detachDrag = null;
  let stopSensors = null;
  let recorder = null;
  let recTimer = 0;
  let puzzle = null;
  let flags = { hint: false, revealed: false };   // použil nápovedu / pozrel si riešenie
  let finished = false;                           // úloha je dohraná (vyriešená alebo pozreté riešenie)
  let solutionIndex = 0;                          // ktoré z viacerých riešení sa práve ukazuje
  let confirmTimer = 0;
  const touch = isTouchDevice();

  /* ---------- Kostra obrazovky ---------- */
  app.innerHTML = `
    <div class="play" data-accent="${cat.accent}">
      <header class="play-head">
        <a class="icon-btn play-close" href="#/" data-i18n-attr="aria-label:play.exit;title:play.exit">${icon('close')}</a>
        <div class="progress" role="progressbar" aria-valuemin="0">
          <span class="progress-fill"></span>
        </div>
        <span class="play-count mono" aria-hidden="true"></span>
      </header>

      <section class="play-body">
        <div class="play-info">
          <p class="eyebrow">
            <span class="tag tag--accent">${t(`cat.${catId}`)}</span>
            <span class="mono pid"></span>
          </p>
          <h1 class="goal" id="goal"></h1>
          <div class="chips">
            <span class="chip chip--moves"><span data-i18n="play.moves">${t('play.moves')}</span> <b class="mono" id="moves">0/1</b></span>
            <span class="chip chip--mode" id="mode"></span>
            <span class="chip chip--replay" id="replay-chip" hidden>${icon('reset')} <span>${t('play.replay')}</span></span>
            <span class="chip chip--rec" id="rec-chip" hidden>${icon('rec')} <b class="mono" id="rec-time">00:00</b></span>
          </div>
        </div>

        <div class="hint-box" id="hint" hidden>
          ${icon('bulb')}
          <p id="hint-text"></p>
        </div>

        <div class="board-wrap">
          <svg class="board" id="board" role="group" aria-describedby="board-tip"></svg>
          <p class="board-tip" id="board-tip"></p>
        </div>

        <div class="sensor-bar" id="sensor-bar" hidden>
          ${icon('phone')}
          <p id="sensor-text"></p>
          <button type="button" class="btn btn-secondary btn-sm" id="sensor-btn" hidden></button>
        </div>
      </section>

      <nav class="play-actions" data-i18n-attr="aria-label:play.tools">
        <button type="button" class="tool" data-act="hint">${icon('bulb')}<span data-i18n="play.hint">${t('play.hint')}</span></button>
        <button type="button" class="tool" data-act="reset">${icon('reset')}<span data-i18n="play.reset">${t('play.reset')}</span></button>
        <button type="button" class="tool" data-act="solution">${icon('eye')}<span id="sol-label">${t('play.solution')}</span></button>
        <button type="button" class="tool tool--rec" data-act="rec" id="rec-btn">${icon('rec')}<span id="rec-label">${t('play.rec')}</span></button>
      </nav>

      <div class="sheet" id="sheet" role="dialog" aria-modal="false" aria-labelledby="sheet-title" hidden></div>
    </div>

    <dialog class="modal" id="video-modal" aria-labelledby="video-title">
      <div class="modal-head">
        <h2 id="video-title" data-i18n="video.title">${t('video.title')}</h2>
        <button type="button" class="icon-btn" data-close data-i18n-attr="aria-label:common.close">${icon('close')}</button>
      </div>
      <video id="video" controls playsinline></video>
      <div class="modal-foot">
        <p class="mono muted" id="video-meta"></p>
        <a class="btn btn-primary btn-sm" id="video-dl">${icon('download')} <span data-i18n="video.download">${t('video.download')}</span></a>
      </div>
    </dialog>

    <dialog class="modal coach" id="coach" aria-labelledby="coach-title">
      <p class="eyebrow"><span class="tag" data-i18n="coach.kicker">${t('coach.kicker')}</span></p>
      <h2 id="coach-title" data-i18n="coach.title">${t('coach.title')}</h2>
      <ol class="coach-steps">
        <li><span class="coach-n mono">01</span><div><b data-i18n="coach.drag">${t('coach.drag')}</b><p>${touch ? t('coach.dragTouch') : t('coach.dragMouse')}</p></div></li>
        <li><span class="coach-n mono">02</span><div><b data-i18n="coach.rotate">${t('coach.rotate')}</b><p>${touch ? t('coach.rotateTouch') : t('coach.rotateMouse')}</p></div></li>
        <li><span class="coach-n mono">03</span><div><b data-i18n="coach.stack">${t('coach.stack')}</b><p data-i18n="coach.stackText">${t('coach.stackText')}</p></div></li>
        ${touch && sensorsSupported() ? `<li><span class="coach-n mono">04</span><div><b data-i18n="coach.sensors">${t('coach.sensors')}</b><p data-i18n="coach.sensorsText">${t('coach.sensorsText')}</p></div></li>` : ''}
      </ol>
      <button type="button" class="btn btn-primary btn-block" data-close data-i18n="coach.ok">${t('coach.ok')}</button>
    </dialog>`;

  const $ = sel => app.querySelector(sel);
  const svg = $('#board');
  const sheet = $('#sheet');
  const videoModal = $('#video-modal');
  const coach = $('#coach');

  app.querySelectorAll('dialog [data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  videoModal.addEventListener('close', () => { $('#video').pause(); });

  /* ---------- Načítanie úlohy ---------- */
  function load() {
    finished = false;
    solutionIndex = 0;
    hideSheet();
    // Opakovanie: konkrétna dohraná úloha, vždy od začiatku a bez ukladania rozohraného stavu.
    const replay = !!replayId && store.isReplayable(catId, replayId);
    const id = replay ? replayId : store.currentPuzzleId(catId);
    puzzle = data.byId.get(id);
    if (!puzzle) {
      location.hash = '#/';
      return;
    }
    const c = store.category(catId);
    const saved = replay ? null : c.board;
    $('#replay-chip').hidden = !replay;
    flags = { hint: !!(saved && saved.hint), revealed: false };

    if (detachDrag) detachDrag();
    if (board) board.destroy();
    board = new Board(svg, puzzle, labels());
    game = new Game(puzzle, board, { onChange, onSolved });
    game.start(saved);
    detachDrag = attachDrag(board, game, { onInteract: hideCoachTip });

    texts();
    progress();
    showHint(flags.hint);
    if (!store.get().coachSeen) {
      store.set({ coachSeen: true });
      coach.showModal();
    }
  }

  function labels() {
    return {
      trayLabel: t('play.tray').toUpperCase(),
      matchLabel: n => t('play.matchAria', { n })
    };
  }

  /** Texty závislé od jazyka (volá sa aj pri prepnutí SK/EN). */
  function texts() {
    $('#goal').textContent = tx(puzzle.goal);
    $('#hint-text').textContent = tx(puzzle.hint);
    $('.pid').textContent = puzzle.id.toUpperCase();
    $('#mode').textContent = t(`mode.${puzzle.mode}`, { n: puzzle.moves });
    $('.tag--accent').textContent = t(`cat.${catId}`);
    svg.setAttribute('aria-label', t('play.boardAria'));
    $('#board-tip').textContent = touch ? t('play.tipTouch') : t('play.tipMouse');
    $('#sol-label').textContent = t('play.solution');
    $('#rec-label').textContent = recorder ? t('play.stop') : t('play.rec');
    if (board) board.setLabels(labels());
    moves();
    sensorsUi();
  }

  function progress() {
    const c = store.category(catId);
    const total = c.done.length + c.queue.length;
    const done = c.done.length;
    const bar = $('.progress');
    bar.setAttribute('aria-valuemax', String(total));
    bar.setAttribute('aria-valuenow', String(done));
    bar.setAttribute('aria-label', t('play.progress', { done, total }));
    $('.progress-fill').style.width = `${(done / total) * 100}%`;
    $('.play-count').textContent = replayId ? `${done}/${total}` : `${done + (finished ? 0 : 1)}/${total}`;
  }

  function moves() {
    if (!game) return;
    const used = game.movesUsed();
    const el = $('#moves');
    el.textContent = `${used}/${puzzle.moves}`;
    el.parentElement.classList.toggle('is-over', used > puzzle.moves);
  }

  /* ---------- Udalosti hry ---------- */
  let overWarned = false;
  /** Po každom ťahu: počítadlo, uloženie rozohranej dosky, upozornenie na priveľa ťahov. */
  function onChange() {
    moves();
    if (!finished && game.matches && !replayId) {
      store.saveBoard(catId, { ...game.serialize(), hint: flags.hint });
    }
    const over = game.movesUsed() > puzzle.moves;
    if (over && !overWarned) toast(t('play.tooMany', { n: puzzle.moves }));
    overWarned = over;
  }

  /** Hráč úlohu vyriešil sám: hviezdičky, XP, ukončenie videa a panel s výsledkom. */
  async function onSolved() {
    if (finished) return;
    finished = true;
    const stars = flags.hint ? 2 : 3;
    const xp = replayId ? 0 : (flags.hint ? XP_HINT : XP_CLEAN);
    const better = replayId ? store.improveStars(catId, puzzle.id, stars) : false;
    const res = replayId ? { roundDone: true, levelUp: false } : store.completePuzzle(catId, puzzle.id, { stars, xp });
    renderStats();
    progress();
    board.svg.classList.add('is-solved');
    let video = null;
    if (recorder) {
      recorder.showBanner(t('video.solved'));
      await wait(1200);   // nech je nápis vo videu chvíľu vidieť
      video = await stopRecording(false);
    }
    showSheet('ok', {
      title: t(res.levelUp ? 'sheet.levelUp' : 'sheet.ok'),
      lines: [
        `<span class="sheet-stars">${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}">${icon('star')}</span>`).join('')}</span> <b class="mono">+${xp} XP</b>`,
        replayId ? (better ? `<b>${t('sheet.replayBetter')}</b>` : t('sheet.replayNote')) : '',
        !replayId && res.roundDone ? `<b>${t('sheet.roundDone')}</b>` : ''
      ],
      video,
      next: res.roundDone
    });
  }

  /* ---------- Nástroje ---------- */
  function showHint(on) {
    $('#hint').hidden = !on;
    app.querySelector('[data-act="hint"]').classList.toggle('is-on', on);
  }

  function doHint() {
    if (finished) return;
    const open = $('#hint').hidden;
    if (open && !flags.hint) {
      flags.hint = true;
      store.saveBoard(catId, { ...game.serialize(), hint: true });
    }
    showHint(open);
  }

  async function doReset(source) {
    if (finished || game.locked) return;
    await game.reset();
    if (source === 'shake') toast(t('play.resetShake'));
  }

  async function doSolution(source) {
    if (game.locked) return;
    if (finished && !flags.revealed) return;
    const btn = app.querySelector('[data-act="solution"]');
    // Prvé kliknutie si vypýta potvrdenie (riešenie znamená 0 hviezdičiek).
    if (source === 'button' && !finished && !btn.classList.contains('is-confirm')) {
      btn.classList.add('is-confirm');
      $('#sol-label').textContent = t('play.solutionConfirm');
      clearTimeout(confirmTimer);
      confirmTimer = setTimeout(() => {
        btn.classList.remove('is-confirm');
        $('#sol-label').textContent = t('play.solution');
      }, 3200);
      return;
    }
    btn.classList.remove('is-confirm');
    $('#sol-label').textContent = t('play.solution');
    if (source === 'tilt') toast(t('play.solutionTilt'));
    hideSheet();
    await revealSolution(solutionIndex);
  }

  /** Ukáže riešenie (animáciou). Úloha sa tým počíta za dohranú, ale bez hviezdičiek a XP. */
  async function revealSolution(index) {
    if (!finished) {
      finished = true;
      flags.revealed = true;
      if (!replayId) store.completePuzzle(catId, puzzle.id, { stars: 0, xp: 0 });
      renderStats();
      progress();
    }
    await game.playSolution(index);
    let video = null;
    if (recorder) {
      recorder.showBanner(t('video.solution'), '#111214');
      await wait(1000);
      video = await stopRecording(false);
    }
    solutionSheet(index, video);
  }

  /** Panel pod riešením: zápis riešenia, ďalšie riešenie, nahratie videa, pokračovanie. */
  function solutionSheet(index, video = null) {
    const n = puzzle.solutions.length;
    const sol = puzzle.decode ? puzzle.decode(puzzle.solutions[index % n]).replace(/ /g, '') : null;
    showSheet('info', {
      title: t('sheet.solution'),
      lines: [
        sol ? `<b class="mono sheet-eq">${esc(sol)}</b>` : '',
        n > 1 ? t('sheet.solutionOf', { i: (index % n) + 1, n }) : '',
        replayId ? t('sheet.replayNote') : t('sheet.noStars')
      ],
      video,
      other: n > 1,
      recordSolution: recordingSupported(),
      next: replayId || store.category(catId).queue.length === 0
    });
  }

  /* ---------- Videozáznam ---------- */
  function recMeta() {
    return {
      category: t(`cat.${catId}`),
      goal: tx(puzzle.goal),
      accent: ACCENT_HEX[cat.accent],
      movesLabel: (u, m) => `${t('play.moves').toUpperCase()} ${u}/${m}`
    };
  }

  function startRecording() {
    if (!recordingSupported()) {
      toast(t('video.unsupported'));
      return false;
    }
    try {
      recorder = new Recorder(game, recMeta());
      recorder.start();
    } catch (err) {
      console.error(err);
      recorder = null;
      toast(t('video.unsupported'));
      return false;
    }
    $('#rec-chip').hidden = false;
    $('#rec-btn').classList.add('is-on');
    $('#rec-label').textContent = t('play.stop');
    $('#rec-btn').querySelector('use').setAttribute('href', '#i-stop');
    recTimer = setInterval(() => { $('#rec-time').textContent = formatTime(recorder.elapsed()); }, 250);
    return true;
  }

  async function stopRecording(openModal = true) {
    if (!recorder) return null;
    const r = recorder;
    recorder = null;
    clearInterval(recTimer);
    $('#rec-chip').hidden = true;
    $('#rec-btn').classList.remove('is-on');
    $('#rec-label').textContent = t('play.rec');
    $('#rec-btn').querySelector('use').setAttribute('href', '#i-rec');
    $('#rec-time').textContent = '00:00';
    const video = await r.stop();
    video.name = `strike-${puzzle.id}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${video.ext}`;
    if (openModal) openVideo(video);
    return video;
  }

  function openVideo(video) {
    const v = $('#video');
    // Chrome zapisuje WebM z MediaRecorder bez dĺžky; skok na koniec ju doplní a posúvanie funguje.
    v.onloadedmetadata = () => {
      if (v.duration === Infinity || Number.isNaN(v.duration)) {
        v.ontimeupdate = () => {
          v.ontimeupdate = null;
          v.currentTime = 0;
        };
        v.currentTime = 1e101;
      }
    };
    v.src = video.url;
    $('#video-dl').href = video.url;
    $('#video-dl').setAttribute('download', video.name);
    $('#video-meta').textContent = `${video.name} · ${video.seconds} s · ${(video.blob.size / 1024).toFixed(0)} kB`;
    videoModal.showModal();
  }

  function toggleRec() {
    if (recorder) stopRecording(true);
    else if (startRecording()) toast(t('video.started'));
  }

  /** Nahrá video s animáciou riešenia (tlačidlo v paneli riešenia). */
  async function recordSolution(index) {
    if (game.locked) return;
    hideSheet();
    if (!startRecording()) return;
    await wait(400);
    await game.reset(250);
    await wait(500);
    await game.playSolution(index);
    recorder.showBanner(t('video.solution'), '#111214');
    await wait(1200);
    const video = await stopRecording(false);
    openVideo(video);
    solutionSheet(index, video);
  }

  /* ---------- Spodný panel s výsledkom ---------- */
  function showSheet(kind, opt) {
    const iconName = kind === 'ok' ? 'check' : 'eye';
    sheet.className = `sheet sheet--${kind}`;
    sheet.innerHTML = `
      <div class="sheet-inner">
        <div class="sheet-badge">${icon(iconName)}</div>
        <div class="sheet-text">
          <h2 id="sheet-title">${opt.title}</h2>
          ${opt.lines.filter(Boolean).map(l => `<p>${l}</p>`).join('')}
        </div>
        <div class="sheet-btns">
          ${opt.video ? `<button type="button" class="btn btn-secondary" data-sheet="video">${icon('rec')} ${t('sheet.watchVideo')}</button>` : ''}
          ${opt.other ? `<button type="button" class="btn btn-secondary" data-sheet="other">${t('sheet.other')}</button>` : ''}
          ${opt.recordSolution ? `<button type="button" class="btn btn-secondary" data-sheet="record">${icon('rec')} ${t('sheet.recordSolution')}</button>` : ''}
          <button type="button" class="btn ${kind === 'ok' ? 'btn-ok' : 'btn-primary'}" data-sheet="next">${opt.next ? t('sheet.home') : t('sheet.next')} ${icon('arrow')}</button>
        </div>
      </div>`;
    sheet.hidden = false;
    requestAnimationFrame(() => sheet.classList.add('is-open'));
    const nextBtn = sheet.querySelector('[data-sheet="next"]');
    nextBtn.focus({ preventScroll: true, focusVisible: false });
    sheet.querySelector('[data-sheet="video"]')?.addEventListener('click', () => openVideo(opt.video));
    sheet.querySelector('[data-sheet="other"]')?.addEventListener('click', async () => {
      solutionIndex = (solutionIndex + 1) % puzzle.solutions.length;
      hideSheet();
      await revealSolution(solutionIndex);
    });
    sheet.querySelector('[data-sheet="record"]')?.addEventListener('click', () => recordSolution(solutionIndex));
    nextBtn.addEventListener('click', () => {
      if (opt.next) {
        if (!replayId) toast(t('sheet.roundToast'));
        location.hash = '#/';
      } else {
        board.svg.classList.remove('is-solved');
        load();
      }
    });
    if (kind === 'ok') burst();
  }

  function hideSheet() {
    sheet.classList.remove('is-open');
    sheet.hidden = true;
    sheet.innerHTML = '';
  }

  /** Malá oslava: zápalky sa rozletia od odznaku. */
  function burst() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const badge = sheet.querySelector('.sheet-badge');
    if (!badge) return;
    const wrap = document.createElement('div');
    wrap.className = 'burst';
    wrap.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 12; i++) {
      const s = document.createElement('i');
      const ang = (i / 12) * 360 + Math.random() * 20;
      s.style.setProperty('--a', `${ang}deg`);
      s.style.setProperty('--d', `${60 + Math.random() * 50}px`);
      wrap.appendChild(s);
    }
    badge.appendChild(wrap);
    setTimeout(() => wrap.remove(), 900);
  }

  /* ---------- Senzory ---------- */
  function sensorsUi() {
    const bar = $('#sensor-bar');
    if (!touch || !sensorsSupported()) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    const btn = $('#sensor-btn');
    if (stopSensors) {
      $('#sensor-text').textContent = t('sensors.on');
      btn.hidden = true;
    } else {
      $('#sensor-text').textContent = t('sensors.off');
      btn.hidden = false;
      btn.textContent = t('sensors.enable');
    }
  }

  function enableSensors() {
    if (stopSensors) return;
    stopSensors = startSensors({
      onTiltLeft: () => { if (!game.locked) doSolution('tilt'); },
      onDoubleShake: () => doReset('shake')
    });
    sensorsUi();
  }

  $('#sensor-btn').addEventListener('click', async () => {
    if (await requestPermission()) {
      enableSensors();
    } else {
      toast(t('sensors.denied'));
    }
  });

  if (touch && sensorsSupported() && permissionGranted()) enableSensors();

  /* ---------- Tlačidlá a klávesnica ---------- */
  app.querySelector('.play-actions').addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'hint') doHint();
    else if (act === 'reset') doReset('button');
    else if (act === 'solution') doSolution('button');
    else if (act === 'rec') toggleRec();
  });

  function onKey(e) {
    if (e.target.closest('input, textarea, dialog[open]')) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'h' || e.key === 'H') doHint();
    else if (e.key === 'Backspace') { e.preventDefault(); doReset('key'); }
  }
  document.addEventListener('keydown', onKey);

  function hideCoachTip() {
    $('#board-tip').classList.add('is-faded');
  }

  load();

  return {
    onLang: texts,
    async destroy() {
      document.removeEventListener('keydown', onKey);
      clearTimeout(confirmTimer);
      if (recorder) await stopRecording(false);
      if (stopSensors) stopSensors();
      if (detachDrag) detachDrag();
      if (board) board.destroy();
      if (videoModal.open) videoModal.close();
    }
  };
}
