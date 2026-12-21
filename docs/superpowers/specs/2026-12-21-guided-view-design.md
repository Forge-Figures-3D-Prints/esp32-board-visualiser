# Guided and Full: one tool, two views

Status: approved on 2026-12-21.

“Decided” marks what was agreed in conversation on 2026-12-21. Everything else is a proposal.

## Why

The tool works well for people who know what they're doing and is too much for a beginner. Seen on the live site on 2026-12-21, a first visit on a computer shows 22 things to add in one list, five tabs with nothing to say which comes next, and terms such as MISO and SCL on the board. It asks “What are you connecting?”, but a beginner is more likely to know what they want to make.

There's a second gap. With a sensor and a display in one setup, the display says “It works!” and how long the board has been on. It never shows the reading.

## Goals

1. A beginner can go from an idea to a working gadget without reading code or choosing a pin.
2. At every point in Guided, it's clear what to do next.
3. Experienced people lose nothing and aren't slowed down.
4. A display shows what the sensors read.

## Non-goals

- No new boards or parts.
- No second site, address or account.
- No change to what Full can do, apart from the display and the switch between views.
- No run limits, battery mode, usage counts, Wi-Fi page or printed cases. Those come later, if at all.

## What would make this a failure

- Someone who came from a search for a pinout can't read the pinout straight away.
- Switching views loses or changes a setup.
- Links people have shared or setups they've saved stop opening.
- Guided becomes a second copy of the tool, where every fix has to be made twice.
- The page suggests a project has been tried on a real board when it hasn't.

## Approaches

| Approach | Trade-off |
|---|---|
| **One tool, two views** (decided) | A simple path for beginners and nothing lost for the rest. Each new feature needs a decision about which view it goes in. |
| Two separate tools | Each could be designed freely, but there would be two to maintain, and people would have to choose before knowing which they need. |
| One simpler view for everyone | Least to maintain, but it slows experienced people or still shows beginners too much. |

## The two views

- They're called **Guided** and **Full** (decided). A switch with those two names sits in the bar at the top.
- Both show the same board and the same setup. Switching changes neither, and Undo works across both.
- Which one opens:
  1. A shared link opens in Full (decided). This doesn't change the remembered choice.
  2. Otherwise, the view this visitor last chose (decided).
  3. Otherwise, Full if they have a saved setup on any board (decided).
  4. Otherwise, Guided (decided).
- The view is set before the page draws, the way the theme is, so the page never flips from one to the other.

## Guided

The board stays on screen, and the panel shows four steps in place of the tabs (decided). On a phone, the panel is the same sheet as today.

```
+------------------------------------+--------------------------------+
| [ESP32-C3 SuperMini v] [Detect]    (Guided | Full)  [Undo] [Share v]|
+------------------------------------+--------------------------------+
|                                    | 1 Choose  2 Wire  3 Try  4 Put |
|                                    |--------------------------------|
|        o  [ USB ]  o  3V3          | What do you want to make?      |
|        o           o  GND          |                                |
|   IO8  o           o               | Room monitor                   |
|   IO9  o           o               | Shows temperature and humidity |
|        o           o               | Needs: BME280, OLED display    |
|                                    | [ Make this ]                  |
|                                    | ...                            |
|                                    | Something else: pick parts     |
|                                    |--------------------------------|
|                                    | [ Back ]     [ Next: wire it ] |
+------------------------------------+--------------------------------+
```

The steps are a path, not a gate: any of them can be opened at any time. With nothing set up, steps 2 to 4 say to choose something first and link back to step 1.

### 1. Choose

Four projects (decided). Each card says what it does and the parts it needs.

| Project | Parts | How it starts |
|---|---|---|
| Room monitor | BME280, OLED display | Temperature and humidity on the display |
| Automatic fan | DHT22, D4184 module | Fan on at 28 °C, off again at 26 °C |
| Motion light | Motion sensor, LED | On with movement, then for another minute |
| Desk dial | Dial, OLED display | The dial's voltage on the display |

- **Motion light** was called “Night light” in conversation. It comes on with any movement, day or night, because an output can have only one control, so the name says what it does.
- **The automatic fan** is for a small DC fan with its own supply, and the card says so. It says never to connect it to mains.
- Choosing one replaces the setup, with a message and Undo, as the examples do in Full.
- “Something else” opens the parts list with its search, the same one Full uses.
- Below the choice is what's in the setup, with a way to remove each part.
- The projects are ordinary setups made from existing parts, with the pins picked for the board. Checked on all 15 boards on 2026-12-21: every project fits every board, with nothing to fix, except that the ESP32-CAM has no I2C pins set aside, so it can't do the room monitor or the desk dial. Those two cards stay visible there and say why.

### 2. Wire

- One wire at a time (decided), using the drawing the page already has, with Previous, Next and a tick for connected. The ticks are the same ones Full uses.
- “Unplug the board before you connect anything” stays at the top. Anything to fix comes before the first wire.
- The part's notes are under the drawing. “Show all the wires” opens the full diagram.

### 3. Try

- The “Try it” buttons and sliders, with a drawing of the display when there is one.
- Only the settings that matter for what's in the setup (decided): the levels a reading switches at, and how long something stays on. Each is a plain sentence, such as “Fan on above 28 °C, off below 26 °C”.
- For a setup with nothing to try, it says what the board will do once it's running.

### 4. Put it on your board

- “Put this on my board”, which opens the same window as today. In a browser that can't do it, the step says to open the page in Chrome or Edge on a computer and offers a link to the setup.
- After it's written, what the board prints shows in this step.
- “See the code” opens the Arduino and ESPHome code (decided).

### The board in Guided

- Before anything is chosen, every pin keeps its name and colour, as today. Most people come from a search for a board's pinout, and they need it straight away.
- Once something is chosen, only the pins it uses are labelled (decided). The others keep their number on the board itself.
- Tapping any pin gives a short explanation (decided) and a button, “Set up this pin yourself”, which opens it in Full.
- “Highlight pins” and the colour key are only in Full once something is chosen.
- A setup made in Full opens in Guided too. A pin set up without a part is listed as “Set up in Full”, with a link to it.

## The display

This applies in both views, wherever a setup has the OLED display.

- It shows up to four readings, in the order of the pins their sensors are on, each with its name and unit. A setup doesn't record which part was added first. They're the readings that can already switch an output: temperature, humidity, light, voltage and current.
- If two sensors measure the same thing, the name says which is which.
- A sensor that doesn't answer shows dashes, never an old value.
- With more than four, it shows the first four and the page says so.
- With no such sensor, it keeps today's message.
- The simulation, the Arduino sketch, the ESPHome file and the firmware the page writes all do the same. The page draws the display, with a slider for each reading on it.
- Today's built-in examples have no display with a sensor, so their sketches don't change. The firmware that runs any setup does, so all 16 of its images are rebuilt.

## How it's built

- Guided is one new view beside the others (`src/view-guided.js`), with the projects as data (`src/projects.js`). It uses the setup, undo, parts list, wiring drawings, “Try it”, flashing and code that exist now. Where one of those can only draw into its own tab, it's changed to draw wherever it's asked.
- The display needs a new kind of step in the setup data the firmware reads, added at the end of the list. `kept()` in `src/sim.js` has to keep a reading when the display shows it, not only when a rule uses it.
- Plain ES modules, no packages, no change to the content security policy, as before.

## Order of work

1. **The display.** Useful in Full by itself, and the room monitor and desk dial need it.
2. **Guided.** It goes live only when all four steps work.
3. **The main site and blog post** describe the new view, with new screenshots.

## Checks

- `npm test` covers the projects on every board, which view opens, that switching changes nothing, and the display.
- `npm run compare` covers the display in the firmware. The pretend display has to record what's drawn, which it doesn't yet do.
- In a browser: each project from start to finish, on a computer and at phone width, light and dark, and by keyboard.
- On real boards: a person has to do this. Until someone has, nothing says these projects have been tried on hardware.

## Left to the builder

- The exact words, the look of the cards and steps, and how the readings are laid out on 128 × 64 pixels, as long as they can be read from across a desk.
