// The “Saved setups” window: keeping the setup on show under a name, and opening,
// renaming, deleting and downloading the ones already kept. The list itself is in src/saved.js.
import { BOARDS } from './boards.js';
import { esc } from './page.js';
import { pack, restore } from './sim.js';
import { NAME, add, all, fileName, fromFile, isSaved, origin, putBack, remove, rename, replace, setOrigin, suggest, taken, toFile, unique } from './saved.js';
import { $, app, change, go, isEmpty, onSave, stored } from './state.js';
import { openTab, toast } from './panel.js';

// says: the message above the list, and its buttons: [label, what it does, extra attributes].
let says = null, editing = null;
const day = at => { const d = new Date(at); return isNaN(d) ? '' : ` · ${d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}`; };
const row = x => editing === x.id
  ? `<li><form id="renaming"><label class="sr" for="newname">New name for ${esc(x.name)}</label><input id="newname" type="text" maxlength="${NAME}" autocomplete="off" required value="${esc(x.name)}"><div class="chips"><button class="main">Rename</button><button type="button" data-saved="keep">Cancel</button></div></form></li>`
  : `<li data-id="${esc(x.id)}"><div><b>${esc(x.name)}</b><span>${BOARDS[x.board].name}${day(x.at)}</span><p>${[['download', 'Download'], ['rename', 'Rename'], ['delete', 'Delete']].map(([k, t]) => `<button class="quiet" data-saved="${k}">${t}<span class="sr"> ${esc(x.name)}</span></button>`).join('')}</p></div><button data-saved="open">Open<span class="sr"> ${esc(x.name)}</span></button></li>`;

function drawSaved() {
  const list = all(), empty = isEmpty(app.s);
  $('saving').hidden = empty;
  $('nosaving').hidden = !empty;
  $('savednote').innerHTML = says ? `<div class="note${says.bad ? ' problem' : ''}"><p>${esc(says.text)}</p>${says.does ? `<div class="chips">${says.does.map(([t,, more = ''], i) => `<button data-says="${i}" ${more}>${t}</button>`).join('')}</div>` : ''}</div>` : '';
  $('savedlist').innerHTML = list.map(row).join('');
  $('savednone').hidden = !!list.length;
}
// Shows a message, and moves the keyboard to its first button if it has one.
function say(text, does, bad) {
  says = text ? { text, does, bad } : null;
  drawSaved();
  $('savednote').querySelector('button')?.focus();
  // The button that was just used may be gone, and the keyboard's place with it.
  if (document.activeElement === document.body) $('savedtitle').focus({ preventScroll: true });
  if (says) $('savednote').scrollIntoView({ block: 'nearest' });
}
const quiet = () => say(null);
const nameIt = () => { $('savename').value = (!app.sent && origin(app.b.id)?.name) || unique(suggest(app.s)); };

function download(x) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([toFile(x)], { type: 'application/json' })), download: fileName(x.name) });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// What can still be done with a setup when this browser won't keep it.
const refused = (name, s) => say('It wasn’t saved. This browser is out of space, or is set not to keep anything. Keep the file or the link instead.', [
  ['Download the file', () => download({ name, board: s.board, setup: pack(s) })],
  ...(s === app.s ? [['Copy the link', () => {}, 'data-share data-close']] : []),
], true);

function saved(x) {
  if (!x) return refused($('savename').value.trim(), app.s);
  if (!app.sent) setOrigin(x.board, x.id);
  $('savename').value = x.name;
  say(`“${x.name}” is saved in this browser.`);
}
function saveAs(name) {
  const x = taken(name);
  if (!name.trim()) return $('savename').focus();
  if (!x) return saved(add(name, app.s));
  say(`You already have “${x.name}”. Replace it with the setup on screen?`, [
    ['Replace it', () => saved(replace(x.id, app.s))],
    ['Keep both', () => saved(add(unique(name), app.s))],
    ['Cancel', () => { quiet(); $('savename').focus(); }],
  ]);
}

// Opening one replaces the setup kept for its board, so one that isn't saved can be saved first.
function opening(x) {
  const here = x.board === app.b.id && !app.sent, old = here ? app.s : stored(x.board);
  if (isEmpty(old) || isSaved(old)) return show(x);
  const from = origin(x.board), name = unique(from?.name ?? suggest(old));
  say(`Your current ${BOARDS[x.board].name} setup has changes that aren’t saved. Opening “${x.name}” replaces it.`, [
    [`Save it as “${esc(name)}” first`, () => add(name, old) ? show(x) : refused(name, old)],
    ['Open without saving', () => show(x)],
    ['Cancel', quiet],
  ]);
}
function show(x) {
  $('savedbox').close();
  app.sel = null;
  go(x.board);
  change(restore(x.setup, x.board));
  setOrigin(x.board, x.id);
  openTab('build');
  toast(`${x.name} is open.${x.id ? '' : ' This browser wouldn’t add it to your saved setups.'}`, true);
}
async function openFile(file) {
  if (!file) return;
  let got = { why: 'That file couldn’t be read.' };
  // A setup is a few kilobytes, so anything much bigger isn't one.
  try { got = file.size > 200000 ? { why: 'That file isn’t a setup from this page.' } : fromFile(await file.text()); } catch { /* said below */ }
  if (got.why) return say(got.why, null, true);
  const was = taken(got.name), { s } = got;
  const same = was && was.board === s.board && JSON.stringify(restore(was.setup, was.board)) === JSON.stringify(s);
  const name = same ? was.name : unique(got.name);
  const x = same ? was : add(name, s) || { name, board: s.board, setup: pack(s) };
  opening(x);
}

// An emptied setup no longer comes from a saved one.
onSave(() => { if (isEmpty(app.s)) setOrigin(app.b.id); });
$('saves').addEventListener('click', () => { says = editing = null; nameIt(); drawSaved(); $('savedbox').showModal(); });
// The menu it was opened from has closed, so the keyboard goes back to the menu's button.
$('savedbox').addEventListener('close', () => { if (document.activeElement === document.body || $('savedbox').contains(document.activeElement)) $('sharing').focus({ preventScroll: true }); });
$('openfile').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async e => { const [f] = e.target.files; await openFile(f); e.target.value = ''; });
$('savedbox').addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'saving') return saveAs($('savename').value);
  const name = $('newname').value, id = editing;
  if (!name.trim()) return;
  if (taken(name, id)) {
    say('You already have a setup with that name.', null, true);
    $('newname').value = name;
    return $('newname').focus();
  }
  editing = null;
  if (!rename(id, name)) return say('The name wasn’t changed. This browser is out of space, or is set not to keep anything.', null, true);
  nameIt();
  quiet();
  back(id, 'rename');
});
const back = (id, k) => $('savedlist').querySelector(`[data-id="${id}"] [data-saved="${k}"]`)?.focus();
$('savedbox').addEventListener('click', e => {
  const btn = e.target.closest('button'), k = btn?.dataset.saved;
  if (!btn) return;
  if (btn.dataset.says) return says.does[btn.dataset.says][1]();
  if (!k) return;
  if (k === 'keep') { const id = editing; editing = null; quiet(); return back(id, 'rename'); }
  const { id } = btn.closest('li').dataset, x = all().find(y => y.id === id);
  // Deleted in another tab.
  if (!x) return quiet();
  if (k === 'open') opening(x);
  else if (k === 'download') download(x);
  else if (k === 'rename') { editing = id; quiet(); $('newname').select(); }
  else if (k === 'delete') {
    const from = origin(app.b.id)?.id === id, gone = remove(id);
    if (!gone) return say('It wasn’t deleted. This browser is set not to keep changes.', null, true);
    say(`“${x.name}” is deleted.`, [['Undo', () => { if (putBack(gone)) { quiet(); back(id, 'open'); } else say('It couldn’t be put back.', null, true); }]]);
    if (from) nameIt();
  }
});
