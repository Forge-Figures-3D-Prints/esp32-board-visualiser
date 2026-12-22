# Matter: three projects for smart home apps

Status: approved on 2026-12-22 (“Go ahead”, to the design as put in conversation).

## Why

People asked for examples of Matter devices: something they build that shows up in Apple Home, Google Home, Alexa or Home Assistant. The C6 pages already say those boards suit Matter, but nothing here made one.

## Goals

1. Three more projects in Guided: **Matter light**, **Matter plug** and **Matter room sensor**.
2. The same thing in Full, as an entry in the parts list, with any pins.
3. Flashed from the page like any other setup, then paired by scanning a code the page shows.

## Non-goals

- Thread. Wi-Fi only for now, on every chip.
- Dimming, colour, locks, blinds, fans or thermostats.
- Selling or certifying anything. This is for trying Matter at home.

## What would make this a failure

- The page suggests any of it has been tried on a real board when it hasn't.
- Someone wires mains to the plug.
- Someone can't pair and the page never told them their app needs a setting changed first.
- Saved setups or shared links stop opening.

## Approaches

| Approach | Trade-off |
|---|---|
| **One shared Matter firmware per chip and serial port, which reads the setup** (picked) | Six images, about 13 MB. Any pins, no compiling. Everything has to fit in one image. |
| A firmware per project and board | About 39 files and 85 MB, and a changed pin needs the Arduino IDE. |
| Sketch only, no flashing | Least to build, but the slowest part (a big library and the right partition scheme) lands on the beginner. |

The C6 was the risk. A trial of the shared firmware there, with every device type and six of each, came to 2,911,880 bytes: 92% of the 3 MB the layout leaves.

## What it does

- `matter` is a flag on a setup, like `espnow`. It can't be on with ESP-NOW or either scan: Matter has the radio to itself.
- What goes to the app: every output that each press of a button toggles, as a light (an LED or an onboard LED) or a plug (anything else), and every temperature and humidity reading. At most six, because the C3's library has room for seven endpoints and one is the board itself.
- The app and the button both switch the same thing, and each hears about the other's change.
- After a power cut everything starts off, as in every other setup here, and the app is told so.
- Boards: S3, C3 and C6. On the ESP32 and S2 the library has no Bluetooth pairing, so those say so.
- Pairing uses the library's test code, which is the same on every board: 3497-011-2332. So the page can show the QR code itself. Pair one board at a time.

## Pairing, by app

| App | What it needs | Source |
|---|---|---|
| Apple Home | “Add Anyway” at the uncertified warning | Home Assistant's Matter page |
| Google Home | A project in the Google Home Developer Console with vendor 0xFFF1 and product 0x8000, by the same person | Google's pairing page. **Not needed in practice:** the Google Home app added a test board without it (2026-12-22) |
| Home Assistant | Its phone app, and perhaps “Enable test-net DCL usage” in the Matter Server's settings. On Android, Google's step too | Home Assistant's Matter page; a third-party firmware's guide |
| Alexa | Unknown. Amazon's pages don't say how it treats test devices | Amazon's Matter page |

## Checks

`npm run compare` runs the sketch and the firmware against a pretend Matter with an app that switches things. That proves they match, not that either works. A real board has been paired with Google Home (2026-12-22). **No other app has been tried**, and nothing may say it has.
