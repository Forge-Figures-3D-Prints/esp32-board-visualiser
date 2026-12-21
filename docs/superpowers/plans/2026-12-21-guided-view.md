# Guided view: plan

**Goal:** a beginner goes from an idea to a working gadget in four steps, on the same page, board and setup as Full.

**Spec:** `docs/superpowers/specs/2026-12-21-guided-view-design.md` (approved).

**Approach:** the four steps are four more tabs in the tab list that's already there, so the panel, the phone sheet and the keyboard work as they do now. `<html data-view>` says which set shows. Step 1 is the Build tab with the project cards on top and the examples hidden. The code and the serial monitor move into step 4 while Guided is on, so nothing exists twice.

**Constraints:** plain ES modules, no packages, no CSP change. No change to any sketch, so no firmware is rebuilt. Nothing may say a project was tried on a real board.

**Where it differs from a literal reading of the design**

- Boards with two rows a side, or a plain drawing, have no numbers on the drawing. There, an unused pin keeps a faint number beside the board.
- Making something in Guided counts as choosing Guided. Otherwise rule 3 (“Full if they have a saved setup”) would send a beginner to Full on their second visit.
- “Set up this pin yourself” opens Full for now, and doesn't change the remembered choice. Only the switch does.

## Tasks

### 1. Projects (`src/projects.js`, `test/projects.test.js`)

- `PROJECTS`: `{ room, fan, motion, dial }`, each `{ name, does, parts: [keys], note? }`
- `project(board, key)` returns `{ s }`, or `{ why }` when the board can't do it
- `willDo(s)`: plain sentences for a setup with nothing to try
- Tests, on all 15 boards: every project fits with no problems and can be written to a board; only the ESP32-CAM's room monitor and desk dial return `why`; the fan is on at 28 and off at 26; the light stays on 60 seconds; a link to each opens the same setup; `willDo` says something for every part.

### 2. Which view opens (`src/theme.js`, `test/view.test.js`)

- `whichView()`, global, returns `'guided'` or `'full'` by the four rules; it also sets `data-view` before the page draws.
- Tests run the file itself against pretend storage: a link, each remembered choice, a setup saved on any board, an emptied one, storage that throws, damaged storage.

### 3. The switch and steps (`index.html`, `src/panel.js`, `src/state.js`, `style.css`)

- `guided()` in `state.js`; `setView(v)` in `panel.js`, which moves the shared pieces and opens the matching tab: build and choose, wiring and wire, code and put, monitor and put.
- `openTab('wiring')` in Guided opens step 2, and so on, so callers don't need to know which view is on.

### 4. The steps (`src/view-guided.js`, small exports from the other views)

- Choose, Wire, Try and Put as the design describes, plus the box about a tapped pin and Back / Next.

### 5. The board in Guided (`src/view-board.js`, `style.css`)

### 6. Checks

- `npm test`, `npm run build`; `npm run compare` isn't needed unless `sim.js`, `setup.js` or `readings.js` change.
- In a browser: the four projects start to finish, 1280 and 375 wide, light and dark, by keyboard; switching both ways keeps the setup; a link opens in Full; a setup made in Full opens in Guided; the ESP32-CAM; a double-row board; the motor driver.

### 7. README, publish, then the main site and blog post.

## Most likely to go wrong

- A slider or number box is rebuilt while someone is using it.
- The panel was folded away in Full, so Guided opens with no steps showing.
- Undo after a project leaves Guided on a wire that isn't there any more.
- The remembered choice is ESPHome, and Guided shows ESPHome's steps for “Put this on my board”.
- A phone's bar has no room for the switch.
