# Sensor rules

**Why:** only buttons, switches, touch buttons and motion sensors can control an output. Letting a reading do it ("fan on above 28 °C") means someone can design, try and flash a working gadget without writing code. Approved 2026-12-20.

## What it does
- “Controlled by” on an output lists the sensors in the setup beside its inputs. A rule has a reading, above or below, the level that switches it on, and the level that switches it off again. The gap between the two stops a relay chattering, and is filled in.
- Readings: temperature and humidity (DHT22, BME280, AHT20), light (VEML7700, BH1750), voltage and current (INA219), and the voltage on any analog pin (dial, light sensor, soil moisture).
- After three readings in a row with no answer, the output goes off. An analog pin can't tell that a wire is loose.
- “Try it” has a slider for each reading in use. The sketch, ESPHome file, links, moving boards and the flashable firmware all carry rules. Old links keep working.

## Not in it
- More than one control on an output, and/or, changing a speed or brightness from a reading, the MPU6050, the time of day.
- A run limit (such as a pump for 10 seconds, then a 5 minute wait). Worth adding next, because soil sensors react slowly.

## Approaches
1. **Extend the link an output already has (chosen).** One place says what controls an output, and everything that follows links follows rules.
2. A separate Rules tab. Room for and/or later, but two places could then control one output.
3. Generate code only, with no simulation or flashing. Less work, but it couldn't be tried on the page.

## How
- The output's pin holds `by` (the sensor's GPIO, or SDA for I2C) and `rule: { read, above, on, off }`. Readings are in `src/readings.js`, whose order is the number used in links and firmware, so only add to the end.
- In a link: `c4r0a1280-1270`. In the firmware's data: a `sense` step, then a `rule` step for each output that follows it.
- A rule is checked straight after its sensor is read, never in between.
