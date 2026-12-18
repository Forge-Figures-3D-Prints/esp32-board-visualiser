# Workbench: a clearer layout for the ESP32 board visualiser

Status: approved on 2026-12-18.

“Decided” marks what was agreed in conversation. Everything else is a proposal.

## Why

The visualiser looks good but is confusing to use. Each feature was added below the last, so it grew into one long page of tools. Checked on the live site on 2026-12-18:

- On a phone, tapping a pin changes settings that are off-screen. Loading an example leaves the board off-screen and the code about 1,500 px away. Loading an example on a computer also happened with the board out of view.
- “Choose parts to connect”, the best starting point, is on the second screen on a computer and the third on a phone. The first buttons people meet are pin groups such as “I2C”, “SPI”, “UART” and “JTAG”.
- 58 buttons are visible at once, nearly all in the same style.
- The VEML7700, D4184, Wi-Fi scan and Bluetooth scan each appear in two places.
- It opens with a four-pin demo that isn't the visitor's.
- The page is 3,481 px tall on a computer and 6,728 px on a phone.

## Goals

1. Whatever you tap, you see the result without scrolling.
2. A first-time visitor knows what to do first.
3. Someone checking one pin gets the answer in one tap, without going through any steps.
4. Each thing has one home.

## Non-goals

- No new simulator features, boards or parts.
- No change to the colours, fonts, logo or board drawings.
- No framework, package or build tool. It stays plain ES modules.
- No change to the content security policy.

## What would make this a failure

- Saved setups or links people have already shared stop opening.
- The built-in examples can no longer be flashed.
- The board pages lose the text search engines read today.
- It becomes a wizard that makes experienced people click through steps.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Workbench** (decided) | Fixes goal 1 for everyone. The biggest change, and returning visitors relearn where things are. |
| Tidy the current page | Quicker, but phones still scroll between the board and its settings. |
| Step-by-step guide | Easiest for beginners, slow for checking one pin. |

## The layout on a computer (900 px and wider)

```
+---------------------------------------------------------------------+
| F  Forge & Firmware                                        (theme)  |
+---------------------------------------------------------------------+
| [ESP32-C3 SuperMini v] [Detect my board]         [Undo] [Share v]   |
+------------------------------------+--------------------------------+
| ESP32-C3 SuperMini pinout          |  Build | Pin | Wiring 2 | Code |
| Tap a pin, or add a part.          |--------------------------------|
|                  [Highlight pins v]|  What are you connecting?      |
|                                    |  [Search parts             ]   |
|   IO5 ---- o  [ USB ]  o ---- 5V   |                                |
|   IO6 ---- o           o ---- GND  |  Relay          GPIO1 [Remove] |
|   ...                              |  OLED display   GPIO8, 9  [..] |
|                                    |                                |
|   colour key, one line             |  [ Add a part ]                |
|   Simulation. LED off. No problems |                                |
+------------------------------------+--------------------------------+
| About the ESP32-C3 SuperMini: specs, uses, pros, cons, sources      |
+---------------------------------------------------------------------+
```

- The board column takes about 60% of the width and the panel 40%. The list of boards down the left side goes, which gives the board more room.
- The panel stays in view as the page scrolls and scrolls inside itself when its content is long. The 44-pin board is taller than a laptop screen, so the board scrolls with the page while the panel stays put.
- “About the board” stays on the page below the workbench rather than moving to its own view as first suggested. Search engines read that text, and it's out of the way there.

## The layout on a phone (under 900 px)

```
+--------------------------+
| C3 SuperMini v    Undo ⋯ |
|                          |
|   the board, full width  |
|                          |
+---------- ==== ----------+
| GPIO1 · Relay            |
| Use as  [Output v]       |
| [ Low ] [ High ]         |
+--------------------------+
| Build  Pin  Wiring  Code |
+--------------------------+
```

- The panel is a sheet fixed to the bottom, with the four tabs always in thumb reach.
- It has three sizes: **closed** (only the tabs), **half** (about 45% of the screen) and **full**. The handle is a button that switches between half and full. Tapping the open tab closes it. No dragging is needed, though it can be added later.
- Tapping a pin opens Pin at half, and the page scrolls just enough that the pin sits above the sheet. This matters on the 44-pin board, which is about a full phone screen tall by itself.
- Wiring and Code open at full. Build opens at half.
- The page has enough space at the bottom that the sheet never covers the end of it.
- With the on-screen keyboard open, the sheet goes to full so the field being typed in stays visible.

## Top bar

- **Board button.** Opens a picker with the 11 boards grouped by chip, each with its pin count and USB type as today. They stay real links. If the current setup isn't empty, the first item is “Move this setup to another board”, which opens today's preview of what changes. Picking a board directly opens that board's own saved setup, as today.
- **Detect my board.** Unchanged. On a phone, or a browser that can't do it, it moves inside the board picker.
- **Undo.** Unchanged. It covers setup changes, not wiring ticks.
- **Share.** A menu with “Copy link to this setup” and “Print pinout card”. “Move” was going to be here too, but it belongs with choosing a board.
- **Notices.** “This setup came from a link” and “A board was plugged in” sit in one strip under the bar.

## Build

The opening tab.

**Empty (a first visit):**

```
What are you connecting?
[ Search parts                         ]
  LED          A light you add yourself      [Add]
  Button       A push button or a reed switch [Add]
  Relay        Switches something bigger      [Add]
  ... all 11 parts, then Wi-Fi scan and Bluetooth scan

Or start from an example
  Onboard LED · Blink · I2C scanner · SPI display · Mixed demo
Just checking a pin? Tap it on the board.
```

**With a setup:** a list of what's in it, then “Add a part”, which shows the same searchable list.

- Each part row shows its name (or the person's own name for it), its pins, and Remove. Tapping the row opens its pin.
- Pins set up by hand are listed the same way, for example “GPIO3 · PWM, 50%”.
- **Add takes effect at once.** There's no separate “Use this setup” step. The new part keeps everything already there, gets the best free pin, and its pins flash on the board. Undo takes it back.
- Each of the limits on how many of a part you can add stays as today.
- When a part can't be added, its row says why in place: “No suitable pin left”, “This board has no I2C pins set aside”, or “GPIO8 is in use as an output. Free it to add this”.
- I2C parts share the same two pins. Removing the last one frees both.
- Search matches the name, the description and common other words (“MOSFET”, “temperature”, “screen”, “motor”). No match says “No part called that yet. You can still set up any pin yourself.”
- Loading an example replaces the setup, and a line says “Replaced your setup. Undo”.
- “Clear everything” and “Estimate battery life” are quiet links at the bottom.

**Removing the duplicates.** The VEML7700, D4184, Wi-Fi and Bluetooth buttons leave the examples list, because they are in the parts list. The examples themselves stay in the code, so their firmware images still work. A VEML7700, Wi-Fi scan or Bluetooth scan added by itself already matches its example. A D4184 doesn't, because the picker chooses a different pin, so **adding a D4184 to an empty board uses the example's pin**. All four can then still be flashed.

## Pin

Opens when a pin or an LED is tapped. Before that it says “Tap a pin on the board to see what it does.”

- Order: pin name, plain-language note, anything to check on this pin, “Use as”, its settings, “Your name for this pin”, then the technical tags (ADC1_CH3 and so on) in a collapsed “Technical details”.
- “Use as” says what each choice is for: Unused, Output (on or off), Input (buttons, switches), PWM (dimming, servos), Analog in (dials, sensors), plus the pin's bus and RGB LED where they apply.
- Pins holding a part show the part first: “GPIO1 · Relay. Connect to IN.” Changing “Use as” to something the part can't use removes the part, as it does today, and now says so.
- Power and ground pins show their note and what connects there.

## Wiring

One checklist, replacing the wiring list above the board and the notes under “Your setup”.

```
Unplug the board before you connect anything.
Relay                                   2 of 3
  [x] 5V     to  VCC
  [x] GND    to  GND
  [ ] GPIO1  to  IN
  Many modules switch on when IN is low...

Good to know
  I2C needs pull-up resistors...
[ Show these pins on the board ]   [ Print pinout card ]
```

- Grouped by part, with each part's note under its wires.
- Ticks are saved on this device for each board. They aren't part of the link or the undo history. If a wire changes, for example because the part moved to another pin, its tick clears.
- A part's pins stay marked on the board as today. Ticked wires lose the highlight, so what's left to connect stands out.
- With no parts: “Add a part to see how to wire it.”

**Problems and advice are separated.** Today they look the same. A *problem* will not work or could do harm (a floating input, only half of I2C set up, a pin held low at startup). *Advice* is always true for that part (pull-up resistors, flyback diodes). Problems show as a number on the Wiring tab, in the line under the board, and on the pin itself. Advice only appears under “Good to know”.

## Code

- Arduino and ESPHome as a two-way switch, then Copy, then the code. ESPHome stays chosen between visits.
- Libraries to install show above the code, because they come first.
- The main button is **“Put this on my board”**. The mockup had “Flash” in the top bar, but only the built-in examples can be flashed, so for most setups it would have led to an apology. This button always leads somewhere:
  - **An example that can be flashed:** opens today's flash window.
  - **Any other setup:** shows numbered steps: install the libraries, copy the sketch, choose this board in the Arduino IDE, upload. The board-specific settings come from today's instructions.
  - **ESPHome chosen:** shows today's ESPHome instructions.
- It's the only filled button in the workbench.
- **Serial monitor** opens from here, and from the flash window when it finishes. It takes over the panel, with a Back button, and keeps its charts, I2C names and controls. It keeps running if you switch tabs, with a dot on Code to show it's connected. Where the browser can't use USB, the button is replaced by one line saying which browsers can.

## Battery life

A window opened from Build. The sums, the starting figures and the “at best” wording don't change.

## Board area

- The nine highlight buttons become one “Highlight pins” menu, each with its one-line meaning. The one in use shows as a chip with a cross to clear it.
- The colour key stays under the board, shortened to one line of swatches: Power, Ground, Easiest, I2C/SPI/UART, Take care, Everything else.
- One status line: “Simulation: nothing here changes a real board. Onboard LED on. No problems found.” Screen readers hear the changes only, not the first sentence each time.
- BOOT and RST still work on the drawing.
- The introduction shrinks to the board name, one line and the simulation note. The page title keeps the same words, at a smaller size.

## What opens when

| Arriving with | Opens |
|---|---|
| Nothing saved | Empty board, Build |
| A saved setup | That setup, Build |
| A shared link with parts | That setup, Wiring |
| A shared link without parts | That setup, Build |

People who visited before but changed nothing have nothing saved, so they get the empty board too.

## Keeping what exists

- The saved-setup format, its keys on the device and the link format don't change. Existing links and setups open as they do now.
- Board addresses, titles, descriptions, canonical links, sitemap and structured data don't change. Board links, specs, uses, pros, cons and sources stay in the HTML that the build writes.
- Sketches for the examples stay identical, so the firmware images don't need rebuilding.

## Accessibility

- The tabs, menus and windows work by keyboard, and focus returns to what opened them.
- Tapping a pin moves the panel but not keyboard focus. The pin button says its panel has opened, and one key press gets there.
- Touch targets stay at least 44 px, apart from the pin rows on the dense boards, which keep today's sizes.
- Motion is limited to the sheet sliding and pins flashing, and both respect reduced motion.
- Light and dark both stay.

## How it gets built

These are calls for the builder to adjust.

- `src/app.js` is 41 KB and does everything. It splits into one file per view (build, pin, wiring, code), one for the board area, one for USB work (detect, flash, monitor) and a small one that holds the setup and tells the rest to redraw.
- Simulator logic stays in `src/sim.js`, `src/pick.js` and `src/parts.js`. New there: add one part to an existing setup, remove a part, an empty starting setup, and a type on each warning (problem or advice).
- Everything new in that logic gets tests. The 65 existing tests keep passing, apart from any that expect the demo as the starting setup.
- It's built on a branch and looked at on a preview address before it replaces the live page.

## Done when

- On a 375 × 812 phone and a 1440 × 900 computer, for every board: tapping any pin, adding any part and loading any example shows the result without scrolling by hand.
- The board is on screen without scrolling on a first visit on both. The tallest boards run past the bottom edge.
- A link and a saved setup made with today's version open correctly.
- The examples flash on a real ESP32-C3 SuperMini and ESP32-S3-DevKitC-1. This needs the owner's boards.
- `npm test` passes and each board's page still contains its specs and board links without JavaScript.
- The README describes the new layout.

Afterwards, on the main website: a new cover image for the blog post, and a check that the post's button names still match.
