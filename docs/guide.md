# How the visualiser works

The details behind the [README](../README.md): every feature, how the firmware is built and where things are in the code.

## The two views

The board sits beside one panel (on a phone, a sheet at the bottom of the screen, which the arrow or a drag on its handle collapses to just the tabs). It has two views of the same setup, and the switch above the board moves between them at any time without changing anything:

**Guided** takes a beginner through four steps:

1. **Choose**: a Wi-Fi and Bluetooth scanner, a room monitor, an automatic fan, a motion light, a desk dial, an ESP-NOW light switch, or a light, plug or room sensor for a smart home app (Matter), or “Something else” for the full list of parts.
2. **Wire**: one wire at a time, each drawn, with a tick for connected.
3. **Try**: work it in the simulation and change its main settings.
4. **Flash your board**: write it to a real one, with the code there for anyone who wants it.

Only the pins in use stand out on the board. Tapping any pin says what it is, and “Set up this pin yourself” opens it in Full.

**Full** has everything, in tabs (on a computer, the arrow beside the tabs folds the panel away to the right edge, and it stays folded on the next visit until a tab or a pin opens it):

- **Build**: add parts one at a time, or start from an example. The page picks the pins.
- **Pin**: what the pin you tapped can do, and how it's used: output (steady or blinking), input, PWM, analog or bus.
- **Wiring**: anything to fix, then each part drawn beside the board with its wires, and a box to tick for each wire as you go.
- **Code**: the matching Arduino sketch or ESPHome file.
- **Monitor**: what a connected board prints. Only shown in browsers that can reach a board (Chrome or Edge on a computer).

A first visit opens in Guided. A welcome window says what the page can do (`src/welcome.js`). It opens by itself once per visit (a browser tab, `sessionStorage.greeted`) until someone ticks “Don’t show this again” (`localStorage.welcome`), never over a link to a setup, and “What can I do here?” brings it back. A link to a setup opens in Full, and so does the page for anyone who already had a setup saved before Guided existed. After that it remembers the last choice (`localStorage.view`, set before the page draws by `src/theme.js`); opening a link doesn't change it. The projects are in `src/projects.js`, and the tests set up, simulate and wire each one on every board. The ESP32-CAM can't do the two that need a display, since it has no I2C pins set aside, and says so. The ESP32 and ESP32-S2 boards can’t do the three Matter ones, and say so too. Only the Matter light has been tried for real (its onboard LED, from Google Home, on an ESP32-C3 SuperMini). None of those that need parts has been built yet. The scanner needs only a board, so it skips Wire, and on the ESP32-S2, which has no Bluetooth, it scans for Wi-Fi alone. The design is in `docs/superpowers/specs/2026-12-21-guided-view-design.md`.

It is a simulation: nothing you set changes a real board until you choose “Flash my board”.

## With a real board

These parts use real hardware, all in Chrome or Edge on a computer:

- “Detect my board” reads the chip and flash size of a board plugged in by USB and opens the matching board, or lists the ones that fit. It restarts the board but never writes to its flash.
- Once a board has been picked in any of the USB dialogs, Chrome lets the page see it again, so it's read automatically when plugged in (and on page load, if it's already plugged in). A bar at the top names the chip and links to the boards that fit; it doesn't switch boards by itself. It never reads a board that is being flashed or monitored, and ignores reconnects for 8 seconds after the page restarted or released a board, since a board with built-in USB reconnects after every restart. A checkbox in “Detect my board” turns it off (`localStorage.autodetect`).
- “Flash my board”, on the Code tab or in the Flash step of Guided, writes the setup on show to a board plugged in by USB, and refuses a board whose chip doesn’t match. An example is written as its own sketch, from an image built ahead of time; a setup counts as an example while its sketch is the same as one. Any other setup is written as data beside ready-built firmware that runs it (see below), so nothing is compiled and nothing leaves the visitor’s computer. The window also leads to the steps for the Arduino IDE, which other browsers get straight away.
- A button, switch, touch button or motion sensor can control any output or onboard LED: each press switches it, or it’s on only while the input is, with an optional time to stay on afterwards. Link them from the suggestion on the Build tab, or under “Controlled by” on the output’s pin or “Controls” on the input’s. “Try it” presses the button in the simulation. The link is kept on the output’s pin (`by`, with `toggle` or `stay`), and its `value` is then the level that means off, for relays that switch on when their pin is low. On a board, an input counts once it has been steady for 30 ms.
- A reading can control an output instead, such as a fan on above 28 °C: temperature and humidity (DHT22, BME280, AHT20), light (VEML7700, BH1750), voltage and current (INA219), or the voltage on any analog pin (a dial, a light sensor, soil moisture). It's under “Controlled by” too. A rule has a level that switches it on and another that switches it off, with a gap between them so a relay doesn't chatter. If a digital sensor gives no answer three times in a row, the output goes off; a loose wire on an analog pin can't be told from a reading. “Try it” has a slider for each reading. An output has one control, either an input or a reading. The readings are in `src/readings.js`, and the design is in `docs/superpowers/specs/2026-12-20-sensor-rules-design.md`.
- An OLED display shows what the sensors in the setup read: temperature, humidity, light, voltage and current, up to four, in the order of their pins (`shown()` in `src/sim.js`). One or two are drawn large. A sensor that doesn’t answer shows dashes. “Try it” draws the display (`src/screen.js`), with a slider for each reading on it. With no such sensor, it says “It works!”. The sketch, the firmware and the ESPHome file all do the same. `npm run compare` checks the sketch against the firmware; neither has been tried on a real display yet, and the ESPHome file hasn’t been run through ESPHome.
- With two or more parts, the Wiring tab’s “Show all parts in one diagram” draws them all around the board (`src/diagram-all.js`). Each board pin in use has one line, parts that share it join at a dot, and lines that only cross have a gap. The motor driver has all 16 pins there, in their real places. “One wire at a time” in that window, and in “Full diagram”, draws a single wire with Previous, Next and a tick for connected. The order of everything is searched for the fewest crossings.
- A TB6612FNG motor driver uses three pins: PWM for the speed on PWMA, and AIN1 and AIN2 for the direction. Its example is a test that runs the motor forward, stops, runs it backward and stops, 2 seconds each. “The motor” on any of its pins changes that to steady forward, backward or stopped, and a button can switch it. When something controls both directions, only one can be on (`otherWay()` in `src/sim.js`): switching one on switches the other off first, and a reading waits for the other to go off. That holds in the simulation, the sketch, the firmware (a `lock` step) and the ESPHome file (`interlock`), and `npm run compare` checks it. The speed pin holds the other two (`in1` and `in2`, `m4-5` in a link), and the driver is taken off if any of the three is used for something else. This plans one motor of the two the chip can run. The Wiring tab also draws the module, chip side up, with every pin in its real place, the motor and its supply; the order is from SparkFun's board file, and other modules, such as Pololu's, differ. “Full diagram” on any part opens its whole drawing large; for this one, that's the board, the module in its real layout, the motor and the supply together (`fullSvg` in `src/diagram.js`, which picks the order of the wires that crosses least).
- “Wi-Fi scan” in the parts list adds a scan to any setup. It needs no network name or password: it only listens for networks and never joins one.
- “Bluetooth scan” in the parts list adds a Bluetooth Low Energy scan to any setup. Every 10 seconds it lists nearby devices with their address, name (if they send one) and signal strength, strongest first. It only listens and never connects or pairs. The ESP32-S2 has no Bluetooth, so its boards don't offer it. With the Wi-Fi scan as well, the sketch is too big for the default partition on the ESP32 and ESP32-C6, so the page says to pick Huge APP in the Arduino IDE; the firmware the page writes already uses it.
- “ESP-NOW” in the parts list shares each press with other boards, straight from board to board with no router. Whatever a press switches is switched on every board in range that has the same kind of setup, and any of them can switch it. Outputs are matched by the order of their GPIO numbers, so the boards can be different kinds. Only outputs that each press toggles are shared (`shared()` in `src/sim.js`). A message is broadcast three times on Wi-Fi channel 1 and says on or off, so a repeat does no harm; nothing is encrypted and nothing checks who sent it, so it isn’t for anything that matters. It can’t run beside the Wi-Fi scan, which keeps changing channel. A board that restarts comes back off, and catches up at the next press. It isn’t in the ESPHome file. `npm run compare` checks the sketch against the firmware, with a pretend board sending messages; it hasn’t been tried between two real boards yet.
- “Matter” in the parts list puts a setup in a smart home app such as Apple Home, Google Home or Home Assistant, over Wi-Fi. Whatever a press toggles becomes a light (an LED) or a plug (anything else), and every temperature and humidity reading becomes a sensor: six things at most, since the C3’s library has room for seven and the board is one (`matterThings()` in `src/sim.js`). The app and the button both switch the same thing. The Matter light project uses the board’s own LED, so it can be tried with nothing wired; the XIAO ESP32C3 has none, so there it’s one to wire up. After a restart everything is off, and the app is told. It works on the S3, C3 and C6; Espressif’s Arduino library can’t pair the ESP32 or S2 over Bluetooth. It can’t run beside ESP-NOW or the scans. The board keeps the library’s test identity, so the pairing code is the same on all of them and the page shows it (`src/matter.js`, `assets/matter-qr.svg`), with what each app needs first. Apps call it uncertified, and it isn’t for anything that matters. `npm run compare` checks the sketch against the firmware with a pretend app. A real board has been paired with Google Home (2026-12-22), with no Developer Console project, although Google’s page asks for one. The recording of it is `assets/matter-google-home.mp4`, with the Wi-Fi names, rooms and account cut out; keep them out of any new one. `assets/matter-light-board.mp4` shows the board’s LED following the app. **The other apps haven’t been tried yet.** The design is in `docs/superpowers/specs/2026-12-22-matter-design.md`.
- A D4184 MOSFET module added to an empty board is a flashable test of it: it starts off, then switches the load on and off every 2 seconds and prints each change. The page shows how to wire it.
- “Highlight pins” above the board (“Analog in”, “I2C”, “Read at boot” and so on) picks out those pins and says in plain words what they’re for. The text lives with each group in `GROUPS` in `src/boards.js`.
- Every pin has a colour for what it’s for, on its pad and label, with a key under the board: red power, black ground, green easiest to use, blue I2C, SPI or UART, yellow take care, white everything else. The rules are in `pinColor` in `src/boards.js`.
- Parts mark the pins to connect on the board, with what each goes to, and flash them for 5 seconds when one is added or you press “Show these pins on the board” on the Wiring tab. With reduced motion on, they are marked without flashing.
- The VEML7700 part reads a VEML7700 light sensor over I2C and prints the light level in lux once a second. It talks to the sensor directly, so it needs no library. It uses gain 1/8 and 100 ms, which Vishay rates at 0.5376 lux per count, with Vishay’s correction formula. Boards without I2C pins (the ESP32-CAM) don’t offer it.
- The “Monitor” tab shows what a board prints at 115200 baud, opened on its own or straight after a flash. It releases DTR and RTS so it never holds the board in reset, and follows a board with built-in USB through a restart, when it comes back as a new port. Every example prints something: its readings, a scan of the I2C bus every 3 seconds when I2C is in use (or the light level with the VEML7700 example), a list of nearby Wi-Fi networks and their signal strength every 5 seconds when the Wi-Fi scan is on, “ON” or “OFF” each time the D4184 example switches, or else once a second a “Running: …” line saying what it’s doing.
- The serial monitor charts the numbers a board prints over the last two minutes, one small chart per reading: what the examples print, and the `name: value` lines most other sketches use. A Wi-Fi or Bluetooth scan can list dozens, so it charts the strongest six. When an I2C scan finds something, it says what is probably at that address. Addresses are shared between parts, so `src/i2c.js` lists likely matches, never a certain one.

## Without a board

These work anywhere, with no board:

- Any pin in use can be given a name, such as “Door sensor”. Names never go into the sketch, so a named example can still be flashed.
- “Copy link to this setup” in the “Save & share” menu puts the pins, their settings and names in the address after a `#`, which browsers don't send to the server. Opening one shows that setup without replacing the visitor's own saved one until they change something, and “Go back to mine” returns to it. A link with parts in it opens on the Wiring tab.
- “Saved setups” in the same menu keeps any number of setups by name, for any board, in the visitor's browser (`ff-saved-setups`). A saved one only changes when someone saves over it. Opening one replaces the setup kept for its board, after offering to save that first, and Undo takes it back. “Download” writes one as a `.json` file, and “Open a file” adds it to the list and opens it. Everything read back goes through `restore()`, as links do. Wiring ticks and simulated readings aren't saved.
- Adding a part (an LED, a relay, a DHT22, an OLED display and so on) picks good pins for it, keeps everything already set up, shows the wiring and writes the sketch. “Undo” takes back any change. Parts and their wiring notes live in `src/parts.js`. Some sketches need an Arduino library, and the page says which.
- The drawings on the Wiring tab come from `src/diagram.js`. Every part is drawn chip side up. The part goes on the side of the board with most of its pins (the motor driver always on the left, so its signal pins face the board), and its own pins are put in an order that keeps wires from crossing, which the tests check for every part on every board. Real parts order their pins differently, so the page says to go by the printed names.
- Wiring ticks are kept on the visitor's device for each board (`ff-wired-<board>`). They're never part of a link, and a part's ticks go when its pins change.
- “Move this setup to another board”, under the board's name, carries a setup over, finding each pin's nearest match, and lists what changes and what that board can't do before anything moves.
- “ESPHome” on the Code tab gives the same setup as an ESPHome file for Home Assistant. Wi-Fi details stay in ESPHome's own secrets file.
- The battery life estimate starts from each board's published sleep current where there is one (`src/battery.js`). For the rest it only knows the chip's own figure, so it says “at best”.
- “Print pinout card” in the “Save & share” menu prints one A4 page (two for a long list of parts) with every pin labelled, what each is used for, and the wiring notes. Choose “Save as PDF” in the print window for a file.

The sun/moon button in the header switches between light and dark. With no choice saved (`localStorage.theme`) the page follows the computer's setting; `src/theme.js` applies a saved choice before the page draws, as its own file because the CSP allows no inline scripts.

## Running and building the site

`npm start` runs it at http://localhost:5173. It needs Node 20 or later and has no packages to install. The local server builds each page from the source as you load it, so edits show on reload. To use another port, set `PORT`.

`npm run build` writes the deployable site to `dist/`, which Vercel runs on every deploy. Pages load their styles and code from `/v/<release>/`, which changes whenever those files do, so a browser never mixes two releases. Both servers map it back to the plain paths.

## Build the example firmware

Each example is compiled from exactly the sketch the page shows into `firmware/`, with `firmware/manifest.json` listing which image goes with which example. The images are committed, because Vercel can’t compile them. Rebuild them whenever the examples or the sketch generator change; the tests fail until you do:

```bash
npm run firmware
```

### Firmware that runs any setup

There is one image per chip and serial port, with and without Wi-Fi and Bluetooth (which make it about four times the size), and one more with Matter for the S3, C3 and C6 (about 2 to 3 MB, built with Matter’s own partition layout). They’re listed under `runners` in the manifest. `scripts/runner.js` makes its sketch from the same functions as the page’s sketches (`compose()` in `src/sim.js`), so a new or changed part is picked up by itself; a new I2C part also needs adding to the end of `DEVICES` in `src/setup.js`. The page turns a setup into a short list of steps with a checksum (`src/setup.js` describes the layout) and writes it to the start of the data partition at 0x310000. When it starts, the firmware reads that list. If there isn’t a whole one, it leaves the pins alone and says so over serial.

The firmware has to do what the sketch on show does, so check that after changing either:

```bash
npm run compare
```

It builds both for your computer against a pretend Arduino (`scripts/pretend`), runs several hundred setups, with parts that answer and parts that don’t, and compares every pin write, bus message and printed line. It needs `clang++`.

### What building needs

`npm run firmware` needs `arduino-cli`, three Arduino libraries (`arduino-cli lib install "DHT sensor library" "Adafruit SSD1306" "Adafruit BME280 Library"`; their licences are in `firmware/LICENSES.txt`) and the ESP32 core (`brew install arduino-cli`, then `arduino-cli config add board_manager.additional_urls https://espressif.github.io/arduino-esp32/package_esp32_index.json`, `arduino-cli core update-index` and `arduino-cli core install esp32:esp32`). Only changed sketches are rebuilt. Images use the plain chip targets with 4 MB DIO flash, and the default partitions for examples or “Huge APP” for the firmware that runs any setup, so they start on any board with that chip, not just the one drawn; native-USB boards get USB CDC on boot, so their serial output comes over USB. The two boards with two USB ports (`TWO_PORTS` in `src/firmware.js`) get an image for each port, and the page writes the one for the port the board is plugged into, so serial output always comes back the way it was flashed. Each image holds the bootloader, partition table and sketch and is written from 0x0.

## Layout

- `src/chips.js`: what each chip's GPIO can do
- `src/boards.js`: each board's header order, buses, LEDs, notes and drawing data
- `src/about.js`: specs, uses, pros and cons for each board
- `src/sim.js`: simulator, warnings and sketch generator
- `src/detect.js`: reads a connected board over Web Serial and works out which boards fit
- `src/firmware.js`: the build settings for each board, and which example a setup is
- `src/flash.js`: writes an image, and a setup, to a connected board
- `src/readings.js`: what each sensor measures, and the rules that switch outputs from it
- `src/screen.js`: the drawing of what an OLED display shows
- `src/setup.js`: a setup as data, for the firmware that runs any setup
- `src/matter.js`: the Matter pairing code and what each app needs
- `src/monitor.js`: the serial monitor
- `scripts/firmware.js`: compiles the images into `firmware/`
- `scripts/runner.js`: makes the sketch of the firmware that runs any setup
- `scripts/compare.js` and `scripts/pretend/`: check that firmware against the page’s sketches
- `src/plot.js` and `src/charts.js`: find the numbers in what a board prints, and chart them
- `src/i2c.js`: what an I2C address probably is
- `src/parts.js`: the parts people can connect, with wiring and the pin setup for each
- `src/view-try.js`: linking inputs to outputs, and the “Try it” box
- `src/pick.js`: chooses pins for parts, and for a setup moving to another board
- `src/esphome.js`: the setup as an ESPHome file
- `src/diagram.js`: the drawing of a part wired to the board
- `src/quote.js`: a WhatsApp quote request for a setup. Nothing on the page uses it since the “Get this built” card was taken off the Build tab (2026-12-20); kept in case it comes back
- `src/battery.js`: the battery life sums
- `src/share.js`: a setup as a link, and back
- `src/card.js`: the printed pinout card
- `src/draw.js`: the board drawing
- `src/app.js`: joins the page up: choosing and moving between boards, sharing, printing and the theme
- `src/saved.js`: saved setups, their names and the file format; `src/view-saved.js` is their window
- `src/state.js`: the open board, its setup, saving and undo
- `src/panel.js`: the panel's tabs and sizes, the menus and the messages that pop up
- `src/view-board.js`, `view-build.js`, `view-pin.js`, `view-wiring.js`, `view-code.js` and `view-battery.js`: the board and each tab
- `src/view-guided.js`: the four steps of the Guided view
- `src/projects.js`: the projects Guided offers, and what a setup does in plain words
- `src/usb.js`: the USB windows and the serial monitor's screen
- `src/ticks.js`: which wires have been ticked off
- `src/page.js`: each board's address, title, description and social tags, shared by the page and the build
- `scripts/build.js`: builds `dist/` with one page per board, `robots.txt` and `sitemap.xml`
- `scripts/serve.js`: the local server
- `assets/`: logo, favicon and fonts, copied from the Forge & Figures site, and `og-card.png`, the image shown when a link is shared (`og.png` is the older one, kept for links shared before 2027)
- `vendor/esptool-js/`: Espressif’s browser library, version 0.7.1, unmodified (Apache 2.0). Loaded only when someone starts a detection or a flash
- `firmware/`: the built example images and their manifest
- `test/`: tests for the pin data, simulator, board detection, flashing, firmware, serial monitor and pages

## Boards

Each has its own page, such as `/xiao-esp32c3`, with its title, description, specs and pros and cons already in the HTML so search engines can read them. The SuperMini is at `/`. Old `#xiao-esp32c3` links still open the right board and move to its new address. Titles must stay within 62 characters and descriptions within 158, which the tests check.

To add a board, add an entry to `DEFS` in `src/boards.js` (component side up, USB at the top) and its pin count to the first test, its specs and advice to `src/about.js`, and the flash and USB it has to `FITS` in `src/detect.js`. If it has native USB, add it to `CDC` in `src/firmware.js`, then run `npm run firmware`. If its RGB LED takes colours in an order other than green, red, blue, set `order` on that LED. Take the pin order from the maker's diagram, and put the link in `source`. Boards vary between makers, so check the labels on yours.
