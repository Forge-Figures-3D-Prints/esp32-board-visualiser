# ESP32-C3 SuperMini visualiser

A [Forge & Firmware](https://forgeandfigures.co.za/smart-home-electronics) tool: an interactive pinout and GPIO simulator for the ESP32-C3 SuperMini. Pick a pin to see its functions, set it as an output, input, PWM, analog or bus pin, and copy the matching Arduino sketch. It is a simulation and does not talk to a real board.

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

- `src/pins.js`: pin data and header order
- `src/sim.js`: simulator, warnings and sketch generator
- `src/app.js`: the page
- `assets/`: logo, favicon and fonts, copied from the Forge & Figures site
- `test/`: tests for the pin data and simulator

Pin order is for the common SuperMini layout with USB-C at the top, component side up. Boards vary between makers, so check the labels on yours.
