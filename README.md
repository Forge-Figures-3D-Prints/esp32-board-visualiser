<p align="center">
  <a href="https://forgeandfigures.co.za/smart-home-electronics"><img src="assets/logo.webp" alt="Forge &amp; Firmware" width="96" height="96"></a>
</p>

<p align="center"><strong>Forge &amp; Firmware</strong><br>the electronics side of <a href="https://forgeandfigures.co.za">Forge &amp; Figures</a>, Cape Town</p>

# ESP32 board visualiser

**Try it: [esp32visualiser.forgeandfigures.co.za](https://esp32visualiser.forgeandfigures.co.za)**

A [Forge & Firmware](https://forgeandfigures.co.za/smart-home-electronics) tool: an interactive pinout and GPIO simulator for common ESP32 boards. Pick a board in the sidebar, pick a pin to see its functions, set it as an output (steady or blinking), input, PWM, analog or bus pin, and copy the matching Arduino sketch. It is a simulation: nothing you set changes a real board.

These parts use real hardware, all in Chrome or Edge on a computer:

- “Detect my board” reads the chip and flash size of a board plugged in by USB and opens the matching board, or lists the ones that fit. It restarts the board but never writes to its flash.
- Once a board has been picked in any of the USB dialogs, Chrome lets the page see it again, so it's read automatically when plugged in (and on page load, if it's already plugged in). A bar at the top names the chip and links to the boards that fit; it doesn't switch boards by itself. It never reads a board that is being flashed or monitored, and ignores reconnects for 8 seconds after the page restarted or released a board, since a board with built-in USB reconnects after every restart. A checkbox in “Detect my board” turns it off (`localStorage.autodetect`).
- “Flash to my board” writes the example on show to a board plugged in by USB. Only the examples can be flashed, from images built ahead of time, and it refuses a board whose chip doesn’t match. A setup counts as an example while its sketch is the same as one.
- “Scan Wi-Fi signal strength” adds a Wi-Fi scan to any setup, and the “Wi-Fi signal” example is just that. It needs no network name or password: it only listens for networks and never joins one.
- “Scan for Bluetooth devices” adds a Bluetooth Low Energy scan to any setup, and the “Bluetooth devices” example is just that. Every 10 seconds it lists nearby devices with their address, name (if they send one) and signal strength, strongest first. It only listens and never connects or pairs. The ESP32-S2 has no Bluetooth, so its boards don't offer it. With the Wi-Fi scan as well, the sketch is too big for the default partition on the ESP32 and ESP32-C6, so the page says to pick Huge APP in the Arduino IDE; the built-in examples never combine the two.
- The “D4184 on/off” example tests one D4184 MOSFET module: it starts off, then switches the load on and off every 2 seconds and prints each change. The page shows how to wire it.
- The buttons above the board (“Analog in”, “I2C”, “Read at boot” and so on) highlight those pins and say in plain words what they’re for. The text lives with each group in `GROUPS` in `src/boards.js`.
- Every pin has a colour for what it’s for, on its pad and label, with a key under the board: red power, black ground, green easiest to use, blue I2C, SPI or UART, yellow take care, white everything else. The rules are in `pinColor` in `src/boards.js`.
- Examples for a part (D4184, VEML7700) mark the pins to connect on the board, with what each goes to, and flash them for 5 seconds when the example loads or you press “Show the pins to connect”. With reduced motion on, they are marked without flashing.
- The “VEML7700 light” example reads a VEML7700 light sensor over I2C and prints the light level in lux once a second. It talks to the sensor directly, so it needs no library. It uses gain 1/8 and 100 ms, which Vishay rates at 0.5376 lux per count, with Vishay’s correction formula. Boards without I2C pins (the ESP32-CAM) don’t offer it.
- “Serial monitor” shows what a board prints at 115200 baud, opened on its own or straight after a flash. It releases DTR and RTS so it never holds the board in reset, and follows a board with built-in USB through a restart, when it comes back as a new port. Every example prints something: its readings, a scan of the I2C bus every 3 seconds when I2C is in use (or the light level with the VEML7700 example), a list of nearby Wi-Fi networks and their signal strength every 5 seconds when the Wi-Fi scan is on, “ON” or “OFF” each time the D4184 example switches, or else once a second a “Running: …” line saying what it’s doing.
- The serial monitor charts the numbers a board prints over the last two minutes, one small chart per reading: what the examples print, and the `name: value` lines most other sketches use. A Wi-Fi or Bluetooth scan can list dozens, so it charts the strongest six. When an I2C scan finds something, it says what is probably at that address. Addresses are shared between parts, so `src/i2c.js` lists likely matches, never a certain one.

These work anywhere, with no board:

- Any pin in use can be given a name, such as “Door sensor”. Names never go into the sketch, so a named example can still be flashed.
- “Copy link to this setup” puts the pins, their settings and names in the address after a `#`, which browsers don't send to the server. Opening one shows that setup without replacing the visitor's own saved one until they change something, and “Go back to mine” returns to it.
- “Choose parts to connect” picks good pins for a list of parts (LEDs, relays, a DHT22, an OLED display and so on), shows the wiring and writes the sketch. Parts and their wiring notes live in `src/parts.js`. Some sketches need an Arduino library, and the page says which.
- “Move to another board” carries a setup over, finding each pin's nearest match, and lists what changes and what that board can't do before anything moves.
- “Show as ESPHome” gives the same setup as an ESPHome file for Home Assistant. Wi-Fi details stay in ESPHome's own secrets file.
- The battery life estimate starts from each board's published sleep current where there is one (`src/battery.js`). For the rest it only knows the chip's own figure, so it says “at best”.
- “Print pinout card” prints one A4 page (two for a long list of parts) with every pin labelled, what each is used for, and the wiring notes. Choose “Save as PDF” in the print window for a file.

The sun/moon button in the header switches between light and dark. With no choice saved (`localStorage.theme`) the page follows the computer's setting; `src/theme.js` applies a saved choice before the page draws, as its own file because the CSP allows no inline scripts.

## Run it

```bash
npm start
```

Then open http://localhost:5173. It needs Node 20 or later and has no packages to install. The local server builds each page from the source as you load it, so edits show on reload.

`npm run build` writes the deployable site to `dist/`, which Vercel runs on every deploy.

## Build the example firmware

Each example is compiled from exactly the sketch the page shows into `firmware/`, with `firmware/manifest.json` listing which image goes with which example. The images are committed, because Vercel can’t compile them. Rebuild them whenever the examples or the sketch generator change; the tests fail until you do:

```bash
npm run firmware
```

It needs `arduino-cli` and the ESP32 core (`brew install arduino-cli`, then `arduino-cli config add board_manager.additional_urls https://espressif.github.io/arduino-esp32/package_esp32_index.json`, `arduino-cli core update-index` and `arduino-cli core install esp32:esp32`). Only changed sketches are rebuilt. Images use the plain chip targets with 4 MB DIO flash and the default partitions, so they start on any board with that chip, not just the one drawn; native-USB boards get USB CDC on boot, so their serial output comes over USB. The two boards with two USB ports (`TWO_PORTS` in `src/firmware.js`) get an image for each port, and the page writes the one for the port the board is plugged into, so serial output always comes back the way it was flashed. Each image holds the bootloader, partition table and sketch and is written from 0x0.

## Test it

```bash
npm test
```

## Layout

- `src/chips.js`: what each chip's GPIO can do
- `src/boards.js`: each board's header order, buses, LEDs, notes and drawing data
- `src/about.js`: specs, uses, pros and cons for each board
- `src/sim.js`: simulator, warnings and sketch generator
- `src/detect.js`: reads a connected board over Web Serial and works out which boards fit
- `src/firmware.js`: the build settings for each board, and which example a setup is
- `src/flash.js`: writes an example’s image to a connected board
- `src/monitor.js`: the serial monitor
- `scripts/firmware.js`: compiles the examples into `firmware/`
- `src/plot.js` and `src/charts.js`: find the numbers in what a board prints, and chart them
- `src/i2c.js`: what an I2C address probably is
- `src/parts.js`: the parts people can connect, with wiring and the pin setup for each
- `src/pick.js`: chooses pins for parts, and for a setup moving to another board
- `src/esphome.js`: the setup as an ESPHome file
- `src/battery.js`: the battery life sums
- `src/share.js`: a setup as a link, and back
- `src/card.js`: the printed pinout card
- `src/draw.js`: the board drawing
- `src/app.js`: the page
- `src/page.js`: each board's address, title, description and social tags, shared by the page and the build
- `scripts/build.js`: builds `dist/` with one page per board, `robots.txt` and `sitemap.xml`
- `scripts/serve.js`: the local server
- `assets/`: logo, favicon and fonts, copied from the Forge & Figures site, and `og.png`, the image shown when a link is shared
- `vendor/esptool-js/`: Espressif’s browser library, version 0.7.1, unmodified (Apache 2.0). Loaded only when someone starts a detection or a flash
- `firmware/`: the built example images and their manifest
- `test/`: tests for the pin data, simulator, board detection, flashing, firmware, serial monitor and pages

## Boards

ESP32 DevKit V1 (30-pin), ESP32-DevKitC V4, ESP32-CAM, LOLIN S2 Mini, ESP32-S3-DevKitC-1, XIAO ESP32S3, ESP32-C3 SuperMini, XIAO ESP32C3, ESP32-C3-DevKitM-1, ESP32-C6-DevKitC-1 and XIAO ESP32C6. Each has its own page, such as `/xiao-esp32c3`, with its title, description, specs and pros and cons already in the HTML so search engines can read them. The SuperMini is at `/`. Old `#xiao-esp32c3` links still open the right board and move to its new address. Titles must stay within 62 characters and descriptions within 158, which the tests check.

To add a board, add an entry to `DEFS` in `src/boards.js` (component side up, USB at the top) and its pin count to the first test, its specs and advice to `src/about.js`, and the flash and USB it has to `FITS` in `src/detect.js`. If it has native USB, add it to `CDC` in `src/firmware.js`, then run `npm run firmware`. Take the pin order from the maker's diagram, and put the link in `source`. Boards vary between makers, so check the labels on yours.
