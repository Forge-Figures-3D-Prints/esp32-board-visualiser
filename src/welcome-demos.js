// The small things to play with in the welcome window, one per card. Each plays once when it
// comes into view, then waits for the visitor: nothing here moves on its own after that.
// With reduced motion nothing plays by itself, and a press goes straight to the result.
const still = matchMedia('(prefers-reduced-motion:reduce)');
const WARM = 25;
const fan = '<g class="blades"><path d="M36 30C28 22 30 10 38 10s10 10-2 20Z"/><path d="M36 30C28 22 30 10 38 10s10 10-2 20Z" transform="rotate(120 36 30)"/><path d="M36 30C28 22 30 10 38 10s10 10-2 20Z" transform="rotate(240 36 30)"/></g><circle class="line" cx="36" cy="30" r="25"/><circle class="solid" cx="36" cy="30" r="4"/><path class="line" d="M36 55v9M24 64h24"/>';
const svg = (w, h, inner) => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${inner}</svg>`;
const WIRES = [['pow', 'M74 24C120 24 138 48 182 48'], ['gnd', 'M74 48C120 48 138 72 182 72'], ['sig1', 'M74 72C120 72 138 24 182 24']];

const HTML = [
  `<button data-make="screen" aria-pressed="false" aria-label="Room monitor">${svg(72, 72, '<rect class="solid" x="6" y="12" width="60" height="42" rx="7"/><path class="line" d="M36 54v10M24 64h24"/><text x="36" y="40">21°</text>')}</button>
   <button data-make="fan" aria-pressed="false" aria-label="Automatic fan">${svg(72, 72, fan)}</button>
   <button data-make="light" aria-pressed="false" aria-label="Light">${svg(72, 72, '<g class="rays line"><path d="M36 2v6M12 11l4 4M60 11l-4 4M4 33h6M62 33h6"/></g><path class="line glass" d="M28 52c0-8-9-10-9-21a17 17 0 0 1 34 0c0 11-9 13-9 21Z"/><path class="line" d="M29 59h14M32 66h8"/>')}</button>`,
  `<button class="wide" data-wires="0">${svg(260, 96, `<rect class="solid" x="10" y="6" width="74" height="84" rx="8"/><rect class="metal" x="26" y="2" width="30" height="16" rx="3"/><rect class="chip" x="24" y="38" width="24" height="24" rx="2" transform="rotate(45 36 50)"/><rect class="solid" x="172" y="6" width="78" height="84" rx="8"/><circle class="led" cx="220" cy="48" r="14"/>${WIRES.map(([c, d]) => `<path class="wire ${c}" d="${d}" pathLength="1"/>`).join('')}${[24, 48, 72].map(y => `<circle class="pad" cx="74" cy="${y}" r="5"/><circle class="pad" cx="182" cy="${y}" r="5"/>`).join('')}`)}</button>`,
  `<button class="push" aria-pressed="false" aria-label="Button that switches the LED">${svg(64, 72, '<circle class="led" cx="32" cy="14" r="11"/><rect class="solid" x="8" y="34" width="48" height="34" rx="7"/><circle class="cap" cx="32" cy="51" r="12"/>')}</button>
   <label><output>21 °C</output><input type="range" min="15" max="35" value="21" aria-label="Temperature, which starts the fan above ${WARM} °C"></label>
   <span class="fan">${svg(72, 72, fan)}</span>`,
  `<button class="wide" data-flash="ready" aria-label="Flash the board, a demonstration">${svg(260, 96, '<rect class="line" x="16" y="8" width="104" height="66" rx="7"/><path class="line" d="M6 84h124"/><rect class="solid pill" x="32" y="27" width="72" height="28" rx="14"/><rect class="bar" x="36" y="31" width="64" height="20" rx="10"/><text class="word" x="68" y="46">Flash</text><path class="tick" d="M58 41l7 7 13-14"/><path class="line" d="M130 80C160 80 146 48 176 48"/><path class="code" d="M130 80C160 80 146 48 176 48"/><rect class="solid" x="184" y="14" width="68" height="68" rx="8"/><rect class="metal" x="174" y="37" width="22" height="22" rx="3"/><rect class="chip" x="206" y="38" width="20" height="20" rx="2" transform="rotate(45 216 48)"/><circle class="led" cx="239" cy="28" r="6"/>')}</button>`,
];

// One run at a time per card: starting another, or touching the card, drops the one before.
function runner() {
  let turn = 0;
  return {
    stop() { turn++; },
    async play(steps) {
      const mine = ++turn;
      for (const [wait, act] of steps) {
        await new Promise(r => setTimeout(r, still.matches ? 0 : wait));
        if (turn !== mine) return;
        act();
      }
    },
  };
}

function choose(el) {
  const run = runner(), all = [...el.querySelectorAll('button')], temp = el.querySelector('text');
  const pick = b => {
    all.forEach(x => x.setAttribute('aria-pressed', x === b));
    temp.textContent = '21°';
    if (b.dataset.make === 'screen') run.play([22, 23, 24].map(n => [350, () => { temp.textContent = `${n}°`; }]));
    else run.stop();
  };
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { intro.stop(); pick(b); } });
  const intro = runner();
  return () => intro.play(all.map((b, i) => [i ? 1500 : 0, () => pick(b)]));
}

function wire(el) {
  const run = runner(), b = el.querySelector('button');
  const set = n => {
    b.dataset.wires = n;
    b.setAttribute('aria-label', n < 3 ? `Connect a wire, ${n} of 3 done` : 'All 3 wires connected and the LED is on. Start again');
  };
  set(0);
  b.addEventListener('click', () => { run.stop(); set((+b.dataset.wires + 1) % 4); });
  // The last wire is left for the visitor.
  return () => run.play([[300, () => set(1)], [900, () => set(2)]]);
}

function trying(el) {
  const run = runner(), push = el.querySelector('.push'), range = el.querySelector('input'), out = el.querySelector('output'), blades = el.querySelector('.fan');
  const show = () => { out.textContent = `${range.value} °C`; range.setAttribute('aria-valuetext', `${range.value} °C, fan ${range.value > WARM ? 'on' : 'off'}`); blades.classList.toggle('on', range.value > WARM); };
  show();
  push.addEventListener('click', () => push.setAttribute('aria-pressed', push.getAttribute('aria-pressed') !== 'true'));
  range.addEventListener('pointerdown', () => run.stop());
  range.addEventListener('input', () => { run.stop(); show(); });
  const to = (from, end) => Array.from({ length: Math.abs(end - from) }, (_, i) => [90, () => { range.value = from + (i + 1) * Math.sign(end - from); show(); }]);
  return () => { if (+range.value === 21) run.play([...to(21, 29), [1600, () => {}], ...to(29, 21)]); };
}

function flash(el) {
  const run = runner(), b = el.querySelector('button');
  const set = s => { b.dataset.flash = s; };
  const go = () => run.play([[0, () => set('ready')], [30, () => set('busy')], [1900, () => set('done')]]);
  b.addEventListener('click', go);
  return go;
}

// Fills the cards the first time the window opens, before it shows, so nothing jumps.
export function demos(dialog) {
  if (dialog.querySelector('.demo')) return;
  const seen = new IntersectionObserver(list => list.filter(x => x.isIntersecting).forEach((x, i) => {
    seen.unobserve(x.target);
    setTimeout(() => { if (!x.target.dataset.used) x.target.play(); }, 500 + i * 700);
  }), { root: dialog, threshold: .8 });
  [choose, wire, trying, flash].forEach((make, i) => {
    const el = document.createElement('div');
    el.className = 'demo';
    el.innerHTML = HTML[i];
    for (const type of ['pointerdown', 'keydown']) el.addEventListener(type, e => { if (e.key !== 'Tab') el.dataset.used = 'yes'; });
    el.play = make(el);
    dialog.querySelectorAll('li')[i].prepend(el);
    if (!still.matches) seen.observe(el);
  });
}
