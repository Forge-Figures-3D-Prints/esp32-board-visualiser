// The window that tells a new visitor what this page can do. It opens by itself once,
// and again whenever "What can I do here?" is chosen. src/theme.js says who is new.
/* global isNew -- from src/theme.js */
import { $, draw } from './state.js';
import { openTab, setView } from './panel.js';
import { demos } from './welcome-demos.js';

function show() { demos($('welcome')); $('welcome').showModal(); }
function start(view, tab) {
  try { localStorage.setItem('view', view); } catch { /* storage is optional */ }
  $('welcome').close();
  setView(view);
  openTab(tab);
  draw();
}
$('what').addEventListener('click', show);
$('towards').addEventListener('click', () => start('guided', 'choose'));
$('topins').addEventListener('click', () => start('full', 'build'));
// A click beside the window closes it too.
$('welcome').addEventListener('click', e => {
  const r = $('welcome').getBoundingClientRect();
  if (e.target === $('welcome') && e.detail && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) $('welcome').close();
});

export function welcome() {
  if (!isNew()) return;
  // Only shown if that can be remembered, so it never comes back on every visit.
  try { localStorage.setItem('welcomed', 'yes'); } catch { return; }
  show();
}
