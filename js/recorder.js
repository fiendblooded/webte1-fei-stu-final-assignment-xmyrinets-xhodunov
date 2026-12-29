// recorder.js
// Videozáznam riešenia. Plocha sa každý snímok prekreslí do skrytého <canvas> z rovnakých
// hodnôt ako SVG (poloha a uhol každej zápalky), canvas.captureStream() dá video stream
// a MediaRecorder z neho vyrobí súbor WebM/MP4 na prehratie a stiahnutie.
// Na rozdiel od nahrávania obrazovky to funguje aj na mobile a nepýta si povolenie.

const MIME_TYPES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4;codecs=avc1',
  'video/mp4'
];

const C = {
  bg: '#ffffff',
  ink: '#111214',
  muted: '#8a8d92',
  line: '#e3e3df',
  plane: '#f4f4f2',
  red: '#e4262c',
  stick: '#1b1c1f',
  stickHi: '#3a3c41',
  green: '#12a150'
};

/** Čas záznamu ako mm:ss (aj pre počítadlo v hre). */
export function formatTime(secs) {
  const s = Math.floor(secs);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function recordingSupported() {
  const canvas = document.createElement('canvas');
  return typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function' && !!pickMime();
}

/** Prvý formát videa, ktorý prehliadač vie nahrávať (Chrome/Firefox WebM, Safari MP4). */
function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  return MIME_TYPES.find(t => MediaRecorder.isTypeSupported(t)) || null;
}

/** Rozdelí text na riadky, ktoré sa zmestia do šírky maxW (canvas nevie zalamovať sám). */
function wrap(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export class Recorder {
  /**
   * @param {import('./game.js').Game} game
   * @param {{category: string, goal: string, accent: string, movesLabel: (used:number,max:number)=>string}} meta
   */
  constructor(game, meta) {
    this.game = game;
    this.meta = meta;
    this.banner = null;
    const view = game.board.view;
    const landscape = view.w / view.h >= 1.1;
    this.w = landscape ? 1280 : 720;
    this.h = landscape ? 720 : 1080;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.canvas.className = 'rec-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
  }

  start() {
    const mime = pickMime();
    if (!mime) throw new Error('MediaRecorder nie je podporovaný');
    // Canvas musí byť v dokumente (Firefox), ale nie je vidieť.
    document.body.appendChild(this.canvas);
    this.mime = mime;
    this.chunks = [];
    this.t0 = performance.now();
    this.draw();
    this.stream = this.canvas.captureStream(30);
    this.rec = new MediaRecorder(this.stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
    this.rec.ondataavailable = e => { if (e.data && e.data.size) this.chunks.push(e.data); };
    this.rec.start(250);
    const tick = () => {
      this.draw();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
    // Záloha pre prípad, že prehliadač pribrzdí requestAnimationFrame.
    this.timer = setInterval(() => this.draw(), 100);
  }

  elapsed() {
    return (performance.now() - this.t0) / 1000;
  }

  /** Nápis cez video (napr. "VYRIEŠENÉ"), zobrazí sa až do konca záznamu. */
  showBanner(text, color = C.green) {
    this.banner = { text, color };
  }

  /** Zastaví záznam a vráti video {blob, url, ext, seconds}. */
  stop() {
    return new Promise(resolve => {
      cancelAnimationFrame(this.raf);
      clearInterval(this.timer);
      this.draw();
      this.rec.onstop = () => {
        this.stream.getTracks().forEach(tr => tr.stop());
        this.canvas.remove();
        const type = this.mime.split(';')[0];
        const blob = new Blob(this.chunks, { type });
        resolve({
          blob,
          url: URL.createObjectURL(blob),
          ext: type === 'video/mp4' ? 'mp4' : 'webm',
          seconds: Math.round(this.elapsed())
        });
      };
      if (this.rec.state !== 'inactive') this.rec.stop();
    });
  }

  /** Nakreslí jeden snímok videa: hlavičku so zadaním a časom, potom dosku so zápalkami. */
  draw() {
    const { ctx, w, h, game, meta } = this;
    const board = game.board;
    const head = 128;

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);

    // Hlavička: značka, kategória, zadanie, čas a ťahy.
    ctx.fillStyle = C.red;
    ctx.fillRect(0, 0, 14, head);
    ctx.fillStyle = C.ink;
    ctx.font = '800 26px Archivo, Arial, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('STRIKE', 40, 26);
    ctx.fillStyle = meta.accent || C.red;
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(meta.category.toUpperCase(), 40, 62);
    // Zadanie: jeden riadok veľkým písmom, dlhšie zadanie na dva riadky menším.
    ctx.fillStyle = C.ink;
    ctx.font = '600 22px Archivo, Arial, sans-serif';
    let lines = wrap(ctx, meta.goal, w - 360);
    if (lines.length > 1) {
      ctx.font = '600 17px Archivo, Arial, sans-serif';
      lines = wrap(ctx, meta.goal, w - 360).slice(0, 2);
    }
    lines.forEach((ln, i) => ctx.fillText(ln, 40, 88 + i * 21));

    ctx.textAlign = 'right';
    ctx.fillStyle = C.red;
    ctx.beginPath();
    ctx.arc(w - 150, 40, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText(formatTime(this.elapsed()), w - 40, 26);
    ctx.fillStyle = C.muted;
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText(meta.movesLabel(game.movesUsed(), game.puzzle.moves), w - 40, 66);
    ctx.textAlign = 'left';

    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, head);
    ctx.lineTo(w, head);
    ctx.stroke();

    // Plocha: viewBox dosky vpísaný do zvyšku obrázka.
    const v = board.view;
    const areaY = head + 20;
    const areaH = h - areaY - 20;
    const s = Math.min((w - 60) / v.w, areaH / v.h);
    const ox = (w - v.w * s) / 2 - v.x * s;
    const oy = areaY + (areaH - v.h * s) / 2 - v.y * s;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    const t = board.tray;
    ctx.fillStyle = C.plane;
    ctx.fillRect(t.x, t.y, t.w, t.h);
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(t.x, t.y, t.w, t.h);
    ctx.setLineDash([]);

    for (const d of game.puzzle.decor) {
      if (d.type === 'cherry') {
        ctx.strokeStyle = '#2b6b2f';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(d.x + 2, d.y - 14);
        ctx.bezierCurveTo(d.x + 6, d.y - 30, d.x + 16, d.y - 38, d.x + 26, d.y - 40);
        ctx.stroke();
        ctx.fillStyle = C.red;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 15, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Zápalky: rovnaký tvar ako v board.js, z vykreslených (animovaných) hodnôt rx, ry, ra.
    for (const m of game.matches) {
      const node = board.nodes.get(m.id);
      const lifted = node && node.classList.contains('is-dragging');
      ctx.save();
      ctx.translate(m.rx, m.ry);
      ctx.rotate(m.ra * Math.PI / 180);
      if (lifted) {
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 8;
      }
      ctx.fillStyle = C.stick;
      ctx.beginPath();
      ctx.roundRect(-46, -4.6, 80, 9.2, 1.6);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = C.stickHi;
      ctx.beginPath();
      ctx.roundRect(-45, -4.6, 76, 2.6, 1.2);
      ctx.fill();
      ctx.fillStyle = C.red;
      ctx.beginPath();
      ctx.ellipse(35.5, 0, 10, 7.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(38.5, -2.6, 3.6, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    if (this.banner) {
      const bh = 76;
      ctx.fillStyle = this.banner.color;
      ctx.fillRect(0, h - bh, w, bh);
      ctx.fillStyle = '#fff';
      ctx.font = '800 30px Archivo, Arial, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.banner.text, 40, h - bh / 2);
      ctx.textBaseline = 'top';
    }
  }
}
