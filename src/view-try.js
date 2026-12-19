// Linking a button, switch or sensor to what it controls, and trying it out: the
// “Try it” box on the Build and Pin tabs. Trying things isn't saved and can't be undone.
import { esc } from './page.js';
import { active, called, canBeControlled, canControl, controls, level, link, linkOf, list, motorAt, partOrPin, press, stayText, upper, usual } from './sim.js';
import { $, app, change, draw, onDraw, onOpen } from './state.js';
import { toast } from './panel.js';

export const nameOf = g => partOrPin(app.s, g) ?? `GPIO${g}`;
const say = g => called(app.s, g);
export const inputs = () => list(app.s).filter(([, c]) => canControl(c)).map(([g]) => g);
export const outputs = () => list(app.s).filter(([, c]) => canBeControlled(c)).map(([g]) => g);
// Buttons are held down. Anything else stays the way you put it.
export const held = g => ['button', 'touch'].includes(app.s.cfg[g].part);
const verb = g => ({ touch: 'Touch', pir: 'Set off' })[app.s.cfg[g].part] ?? (held(g) ? 'Press' : 'Switch on');

export function join(g, by) {
  const was = app.s;
  change(link(was, g, by, by === null ? {} : usual(was.cfg[by])));
  toast(by === null ? `Nothing controls ${say(g)} now.` : `${upper(say(by))} now controls ${say(g)}.`, true);
}

// The first button or sensor with nothing to do, and a part it could switch.
function idea() {
  const busy = new Set(controls(app.s).map(([by]) => by));
  const by = inputs().find(g => app.s.cfg[g].part && !busy.has(g)), to = outputs().find(g => (app.s.cfg[g].part || motorAt(app.s, g)?.in1 === g) && !linkOf(app.s, g));
  return by === undefined || to === undefined ? null : [by, to];
}

// Fills a box, for every link or only those with one pin. The buttons are only
// replaced when there are different ones, so one being held down stays put.
export function drawTry(box, only = null) {
  const rows = controls(app.s).filter(([by, outs]) => only === null || by === only || outs.some(([g]) => g === only)), hint = only === null && idea();
  const html = `${rows.length ? `<h3>Try it</h3>${rows.map(([by]) => `<div class="try"><button id="${box.id}-go${by}" data-try="${by}" aria-describedby="${box.id}-${by}">${verb(by)} ${esc(say(by))}</button><p id="${box.id}-${by}" role="status"></p></div>`).join('')}` : ''}
${hint ? `<div class="note idea"><p>Should ${esc(say(hint[0]))} switch ${esc(say(hint[1]))}?</p><button data-join="${hint}">Link them</button></div>` : ''}`;
  if (box.dataset.html !== html) box.innerHTML = box.dataset.html = html;
  box.hidden = !rows.length && !hint;
  for (const [by, outs] of rows) {
    const on = active(app.s, by), btn = box.querySelector(`[data-try="${by}"]`), p = btn.nextElementSibling;
    btn.setAttribute('aria-pressed', on);
    const says = outs.map(([g, l]) => `${upper(say(g))} is ${glows(g) ? 'on' : 'off'}${l.stay && glows(g) && !on ? `, for ${stayText(l.stay)}` : ''}.`).join(' ');
    if (p.textContent !== says) p.textContent = says;
  }
}
const glows = g => !['Off', 'LED off', 'Unused'].includes(level(app.s, String(g)).text);

// An output that stays on for a while goes off by itself, in real time.
const waits = new Map();
const stop = g => { clearTimeout(waits.get(g)); waits.delete(g); };
onOpen(() => [...waits.keys()].forEach(stop));
onDraw('try', () => {
  const staying = new Map(controls(app.s).flatMap(([, outs]) => outs).filter(([g, l]) => l.stay && app.s.on?.[g]));
  for (const g of waits.keys()) if (!staying.has(g)) stop(g);
  for (const [g, l] of staying) if (!waits.has(g)) waits.set(g, setTimeout(() => { stop(g); app.s = { ...app.s, on: { ...app.s.on, [g]: false } }; draw(); }, l.stay * 1000));
  drawTry($('try'));
});

// The pin panel isn't redrawn while a button is down, because the button is in it.
let down = null;
function hold(g) { if (down !== null) return; down = g; app.s = press(app.s, g, true); draw('pin'); again(); }
function letGo() { if (down === null) return; const g = down; down = null; if (app.s.cfg[g]) app.s = press(app.s, g, false); draw('pin'); again(); }
const again = () => { if ($('trypin')) drawTry($('trypin'), +app.sel); };
function use(g) { if (held(g)) { hold(g); setTimeout(letGo, 250); } else { app.s = press(app.s, g, !active(app.s, g)); draw('pin'); again(); } }
const target = e => { const v = e.target.closest?.('[data-try]')?.dataset.try; return v === undefined ? null : +v; };
document.addEventListener('pointerdown', e => { const g = target(e); if (g !== null && held(g) && !e.button) hold(g); });
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, letGo);
addEventListener('blur', letGo);
document.addEventListener('contextmenu', e => { if (target(e) !== null) e.preventDefault(); });
document.addEventListener('keydown', e => {
  const g = target(e);
  if (g === null || !held(g) || ![' ', 'Enter'].includes(e.key)) return;
  e.preventDefault();
  if (!e.repeat) hold(g);
});
document.addEventListener('keyup', e => { if ([' ', 'Enter'].includes(e.key)) letGo(); });
document.addEventListener('click', e => {
  const pair = e.target.closest?.('[data-join]')?.dataset.join, g = target(e);
  if (pair) { const [by, to] = pair.split(',').map(Number); join(to, by); $('body').focus({ preventScroll: true }); }
  // A held button has already been dealt with, unless something other than a pointer pressed it, such as a screen reader.
  else if (g !== null && (!held(g) || !e.detail)) use(g);
});
