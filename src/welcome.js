// The window that tells a visitor what this page can do. It opens by itself once a visit until
// “Don't show this again” is ticked, and whenever “What can I do here?” is chosen. src/theme.js decides.
/* global greets -- from src/theme.js */
import { $, draw } from './state.js';
import { openTab, setView } from './panel.js';
import { demos } from './welcome-demos.js';

const OFF = 'welcome';
function show() {
  try { $('nowelcome').checked = localStorage.getItem(OFF) === 'off'; } catch { /* storage is optional */ }
  demos($('welcome'));
  $('welcome').showModal();
}
function start(view, tab) {
  try { localStorage.setItem('view', view); } catch { /* storage is optional */ }
  $('welcome').close();
  setView(view);
  openTab(tab);
  draw();
}
// The walkthrough video. Nothing is asked of YouTube until someone presses play, and closing the
// window takes the player away, so it can't carry on unseen.
$('play').addEventListener('click', () => {
  const f = document.createElement('iframe');
  f.src = 'https://www.youtube-nocookie.com/embed/EatTIpTc8BU?autoplay=1&rel=0';
  f.title = 'ESP32 visualiser walkthrough video';
  f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
  f.allowFullscreen = true;
  $('play').hidden = true;
  $('watch').append(f);
  f.focus();
});
$('welcome').addEventListener('close', () => {
  $('watch').querySelector('iframe')?.remove();
  $('play').hidden = false;
});
$('what').addEventListener('click', show);
$('towards').addEventListener('click', () => start('guided', 'choose'));
$('topins').addEventListener('click', () => start('full', 'build'));
// A click beside the window closes it too.
$('welcome').addEventListener('click', e => {
  const r = $('welcome').getBoundingClientRect();
  if (e.target === $('welcome') && e.detail && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) $('welcome').close();
});

$('nowelcome').addEventListener('change', e => {
  try { if (e.target.checked) localStorage.setItem(OFF, 'off'); else localStorage.removeItem(OFF); } catch { /* storage is optional */ }
});

export function welcome() {
  if (!greets()) return;
  // A reload is still the same visit.
  try { sessionStorage.setItem('greeted', 'yes'); } catch { return; }
  show();
}
