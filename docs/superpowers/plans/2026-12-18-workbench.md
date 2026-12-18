# Workbench Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the visualiser's long page with a board that stays in view beside one panel with four tabs.

**Architecture:** `src/state.js` holds the open board, the setup and undo, and tells registered views to open and redraw. Each view file owns its own part of the DOM. Simulator logic stays in `sim.js`, `pick.js` and `parts.js`, which never touch the page.

**Tech Stack:** Plain ES modules, Node 20+, `node --test`. No packages.

**Spec:** `docs/superpowers/specs/2026-12-18-workbench-design.md`

## Global constraints

- Saved-setup keys and format, and the `#pins=` link format, don't change.
- Example sketches stay byte-identical (`test/firmware.test.js` checks them against the manifest).
- The CSP doesn't change: no inline scripts, nothing from other origins.
- `scripts/build.js` still fills the title, board list, specs, uses, pros, cons and sources into the HTML.
- Breakpoint: under 900 px is the phone layout. Touch targets at least 44 px, except dense pin rows.
- Text that can come from a link goes through `esc`. Copy is plain words, curly apostrophes, "colour".

## Review focus

- A link opened over a saved setup: ticks and setup of the visitor's own must survive "Go back to mine".
- A part removed and added again on the same pin: its old ticks must not come back.
- An I2C part when SDA or SCL is in use for something else: refuse with the reason, never overwrite.
- Removing one of two I2C parts: the other keeps the bus.
- A setup saved as empty must reopen empty, not as the demo.

## Files

| File | Job |
|---|---|
| `src/sim.js` | + `blank(board)`, `wires(s)`, `EXAMPLES`; `warnings` entries get a third item, `'problem'` or `'advice'` |
| `src/pick.js` | + `addPart(s, k)`, `removePart(s, g, k)`; `planParts` goes, since nothing plans a whole list any more |
| `src/parts.js` | + `find` words on each part |
| `src/ticks.js` | which wires are ticked, per board |
| `src/state.js` | board, setup, undo, saving, opening; `onOpen`, `onDraw` |
| `src/panel.js` | tabs, phone sheet, menus, toast, scrolling a pin into view |
| `src/view-board.js`, `view-build.js`, `view-pin.js`, `view-wiring.js`, `view-code.js`, `view-battery.js` | one view each |
| `src/usb.js` | detect, flash, serial monitor |
| `src/app.js` | joins them up: board picker, moving, sharing, printing, theme |

## Task 1: Logic

Tests in `test/parts.test.js` and `test/sim.test.js`.

- [ ] `addPart(s, k)` returns `{ s, at }` (`at` = signal GPIO as a string) or `{ why }`. Keeps every existing pin. Every part on every board: wires land on real header pins. A D4184, VEML7700 on an empty board satisfies `exampleFor`.
- [ ] I2C parts join the bus; the second keeps the first; SDA in use as an output gives `why` naming that GPIO; a board without I2C gives `why`.
- [ ] More than `max` of a part gives `why`; a full board gives `why`.
- [ ] `removePart` of one I2C part keeps the other; of the last frees SDA and SCL; of any other part frees its pin only.
- [ ] `restore(null)` and `restore` of damaged data give `blank(board)`; a saved empty setup stays empty.
- [ ] `warnings` third item: the I2C pull-up note, and ADC2 while Wi-Fi is off, are `'advice'`; the rest are `'problem'`.
- [ ] `wires(s)` gives `[{ k, g, name, short, pins: [{ id, to, slot }], notes: [text] }]`.
- [ ] `ticks.js`: `tickKey(part, wire)`, `prune(set, parts)`: a key drops when its part moves or goes.
- [ ] Commit.

## Task 2: Page, state and views

- [ ] New `index.html` with the same build placeholders; `npm test` page tests pass.
- [ ] `state.js`, `panel.js`, the views, `usb.js`, `app.js`, new `style.css` layout.
- [ ] No console errors on any of the 11 boards. Commit.

## Task 3: Check in a browser

At 1440 × 900 and 375 × 812, on every board, by script: tap every header pin, add every part, load every example; assert the pin or a newly marked pin is inside the visible board area and the panel shows it. Then by hand: link and saved setup from the live version, wiring ticks, undo, move, print, ESPHome, battery, keyboard only, dark mode, reduced motion.

- [ ] Fix what that finds. README. Commit.

## Task 4: Preview

- [ ] Independent review of the branch, fixes, then a preview deployment. Not merged until the owner says so.
