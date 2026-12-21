# Live readings on the display: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a setup with the OLED display and a sensor shows the sensor's readings, in the simulation, the sketch, the ESPHome file and the firmware the page writes.

**Architecture:** `shown(s)` in `src/sim.js` lists what the display shows, and everything else follows it. The sketch keeps those values in a `shown[]` array filled straight after each sensor is read, so two DHT22s can't overwrite each other. The firmware gets one `show` step for each row and draws with the same `showReading()` function as the sketch.

**Tech stack:** plain ES modules, `node --test`, clang++ for `npm run compare`, arduino-cli with esp32:esp32@4.0.0.

**Spec:** `docs/superpowers/specs/2026-12-21-guided-view-design.md`, “The display”. Guided gets its own plan afterwards.

## Global constraints

- Up to four readings, in pin order, each with its name and unit. With more, the first four, and the page says so.
- A sensor that doesn't answer shows dashes, never an old value.
- With no such sensor, today's “It works!” message stays.
- Two of the same kind say which is which: the part's name on I2C, otherwise the GPIO.
- The built-in examples' sketches don't change, so only the 16 `runners` images are rebuilt.
- No packages, no change to the content security policy, no names from the visitor in the sketch.

## Review focus

1. Two DHT22s: each row shows its own sensor, not whichever was read last.
2. A sensor that comes loose while running: dashes, then the reading again when it's back.
3. An analog pin: the display says volts, though the sketch reads mV.
4. A reading that's both shown and used by a rule: the rule still works, and its slider appears once.
5. A display with no sensor, or a sensor with no display: the sketch is exactly as it was.

### Task 1: what the display shows, and the sketch

**Files:** `src/readings.js`, `src/sim.js`, `test/display.test.js` (new)

**Produces:** `SHOWS = 4`; `shown(s) → [{ by, read, name, from, unit, dp }]`; `unshown(s) → [{ by, read }]`; `short` and ASCII unit `u` on each reading.

- [x] Tests: BME280 with the display gives Temp and Humidity; two DHT22s have `from` set to their GPIOs; five readings give four and one left over; no display gives none; the sketch has `shown[0] = …` after each read; a display alone, or a sensor alone, gives the same sketch as before.
- [x] Implement, with `showReading(int y, bool big, const char *name, const char *from, float value, int places, const char *unit)`: two rows of 32 px in size 3 for one or two readings, otherwise rows of 16 px in size 2.
- [x] `npm test` passes, apart from the runner images, which are rebuilt in task 3.

### Task 2: ESPHome

**Files:** `src/esphome.js`, `test/display.test.js`

- [x] Tests: each shown sensor has an `id`, the display prints it, current is turned back into mA, and dashes stand in for no answer.
- [x] Implement in `follows()` and the display block.

### Task 3: the firmware

**Files:** `src/setup.js` (`STEP.show = 20`: pin or 0 on I2C, the reading's number, 1 if it says where it's from), `scripts/runner.js`, `scripts/pretend/Arduino.h` (`print`, `setTextWrap`), `scripts/compare.js`, `firmware/`

- [x] Compare setups: the display with each sensor, with two DHT22s, with five or more readings, and with a rule on a shown reading, on every board.
- [x] `npm run compare`: 0 different. Break it on purpose once to prove it notices the display.
- [x] `npm run firmware`, then `npm test` passes in full.

### Task 4: on the page

**Files:** `src/screen.js` (new, `screenSvg(s)` and `screenText(s)`), `src/view-try.js`, `style.css`, `README.md`

- [x] “Try it” draws the display and has a slider for every reading on it. Moving a slider changes the drawing without replacing the slider.
- [x] Check in a browser at computer and phone widths, light and dark, then push and check the live site.
