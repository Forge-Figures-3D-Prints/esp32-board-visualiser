<p align="center">
  <a href="https://esp32visualiser.forgeandfigures.co.za"><img src="assets/logo.webp" alt="Forge &amp; Firmware" width="80" height="80"></a>
</p>

<h1 align="center">ESP32 board visualiser</h1>

<p align="center">Pick your parts, see the wiring, try it in the browser, then flash your ESP32.<br>Free, with nothing to install and no account.</p>

<p align="center"><strong><a href="https://esp32visualiser.forgeandfigures.co.za">Open the visualiser</a></strong></p>

<p align="center">
  <a href="https://esp32visualiser.forgeandfigures.co.za"><img src="docs/images/workbench.webp" alt="An ESP32-C3 SuperMini with its pins labelled and colour coded, beside a wiring diagram for a BME280 sensor"></a>
</p>

## What it does

- **Interactive pinouts** for 15 boards. Tap a pin to see what it can do and what to watch out for.
- **Picks the pins for you.** Add any of 20 common parts, such as a relay, servo, DHT22 or OLED display, and it draws the wiring.
- **Simulates the setup.** Press buttons, move sensor readings and see what switches.
- **Writes the code**, as an Arduino sketch or an ESPHome file.
- **Saves your setups** by name in your browser, or as files you can keep and open on another device.
- **Flashes your board over USB** from the browser, with nothing to compile. It has a serial monitor with charts too.
- **Shares a setup** as a link or a printable pinout card.

New to this? The **Guided** view takes you through a project one step at a time. **Full** has everything.

Flashing, board detection and the serial monitor need Chrome or Edge on a computer. The rest works in any modern browser, phones included.

It's a simulation until you choose “Flash my board”. The Guided projects that need parts haven't been built on real hardware yet, so if you build one, [tell us how it went](https://github.com/Forge-Figures-3D-Prints/esp32-board-visualiser/issues).

## Boards

| Chip | Boards |
| --- | --- |
| ESP32 | [ESP32 DevKit V1](https://esp32visualiser.forgeandfigures.co.za/esp32-devkit-v1), [ESP32-DevKitC V4](https://esp32visualiser.forgeandfigures.co.za/esp32-devkitc-v4), [ESP32-CAM](https://esp32visualiser.forgeandfigures.co.za/esp32-cam) |
| ESP32-S2 | [LOLIN S2 Mini](https://esp32visualiser.forgeandfigures.co.za/lolin-s2-mini) |
| ESP32-S3 | [ESP32-S3-DevKitC-1](https://esp32visualiser.forgeandfigures.co.za/esp32-s3-devkitc-1), [XIAO ESP32S3](https://esp32visualiser.forgeandfigures.co.za/xiao-esp32s3), [ESP32-S3 SuperMini](https://esp32visualiser.forgeandfigures.co.za/esp32-s3-supermini), [ESP32-S3-Zero](https://esp32visualiser.forgeandfigures.co.za/esp32-s3-zero) |
| ESP32-C3 | [ESP32-C3 SuperMini](https://esp32visualiser.forgeandfigures.co.za/), [XIAO ESP32C3](https://esp32visualiser.forgeandfigures.co.za/xiao-esp32c3), [LOLIN C3 Mini](https://esp32visualiser.forgeandfigures.co.za/lolin-c3-mini), [ESP32-C3-DevKitM-1](https://esp32visualiser.forgeandfigures.co.za/esp32-c3-devkitm-1) |
| ESP32-C6 | [ESP32-C6-DevKitC-1](https://esp32visualiser.forgeandfigures.co.za/esp32-c6-devkitc-1), [ESP32-C6 SuperMini](https://esp32visualiser.forgeandfigures.co.za/esp32-c6-supermini), [XIAO ESP32C6](https://esp32visualiser.forgeandfigures.co.za/xiao-esp32c6) |

Boards vary between makers, so check the labels on yours.

## Run it yourself

```bash
npm start
```

Then open http://localhost:5173. It needs Node 20 or later and has no packages to install. To use another port, set `PORT`.

`npm test` runs the tests, and `npm run build` writes the site to `dist/`.

## Contributing

Fixes, new parts and new boards are welcome. [Open an issue](https://github.com/Forge-Figures-3D-Prints/esp32-board-visualiser/issues) to report a problem or ask for a board, or send a pull request. Run `npm test` first, and `npm run compare` too if you change what a setup does on a board.

[How the visualiser works](docs/guide.md) covers every feature in detail, [building the firmware](docs/guide.md#build-the-example-firmware), [the code layout](docs/guide.md#layout) and [adding a board](docs/guide.md#boards).

## Licence

The code is under the [MIT licence](LICENSE). That doesn't cover the Forge & Figures and Forge & Firmware names and logo, or work by others, which keeps its own licence: esptool-js (`vendor/esptool-js/LICENSE`), the libraries in the ready-built firmware (`firmware/LICENSES.txt`), and the Inter and Syne fonts (SIL Open Font License).

Made by [Forge & Firmware](https://forgeandfigures.co.za/smart-home-electronics), the electronics side of [Forge & Figures](https://forgeandfigures.co.za) in Cape Town.
