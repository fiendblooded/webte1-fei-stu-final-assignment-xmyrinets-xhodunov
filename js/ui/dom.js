// ui/dom.js
// Drobné pomocné funkcie pre šablóny a hlásenia.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Ošetrí text pred vložením do HTML šablóny. */
export function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, ch => ESC[ch]);
}

/** Ikona zo SVG sprite v index.html. */
export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
}

let toastTimer = 0;

/** Krátke hlásenie dole na obrazovke. */
export function toast(text, ms = 2600) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), ms);
}

/** Farba akcentu kategórie pre canvas videozáznamu (v CSS sú to premenné v tokens.css). */
export const ACCENT_HEX = { red: '#e4262c', blue: '#1f6bff', yellow: '#d99c00' };
