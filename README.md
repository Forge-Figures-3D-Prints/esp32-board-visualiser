# ESP32 board visualiser

A [Forge & Firmware](https://forgeandfigures.co.za/smart-home-electronics) tool: an interactive pinout and GPIO simulator for common ESP32 boards. Pick a board in the sidebar, pick a pin to see its functions, set it as an output, input, PWM, analog or bus pin, and copy the matching Arduino sketch. It is a simulation and does not talk to a real board.

## Run it

```bash
npm start
```

Then open http://localhost:5173. It needs Python 3 for the local server and has no packages to install.

## Test it

```bash
npm test
```

## Layout

- `src/chips.js`: what each chip's GPIO can do
- `src/boards.js`: each board's header order, buses, LEDs, notes and drawing data
- `src/about.js`: specs, uses, pros and cons for each board
- `src/sim.js`: simulator, warnings and sketch generator
- `src/draw.js`: the board drawing
- `src/app.js`: the page
- `assets/`: logo, favicon and fonts, copied from the Forge & Figures site
- `test/`: tests for the pin data and simulator

## Boards

ESP32 DevKit V1 (30-pin), ESP32-DevKitC V4, ESP32-CAM, LOLIN S2 Mini, ESP32-S3-DevKitC-1, XIAO ESP32S3, ESP32-C3 SuperMini, XIAO ESP32C3, ESP32-C3-DevKitM-1, ESP32-C6-DevKitC-1 and XIAO ESP32C6. Each has its own link, such as `#xiao-esp32c3`; without one, the SuperMini opens.

To add a board, add an entry to `DEFS` in `src/boards.js` (component side up, USB at the top) and its pin count to the first test, and its specs and advice to `src/about.js`. Take the pin order from the maker's diagram, and put the link in `source`. Boards vary between makers, so check the labels on yours.
