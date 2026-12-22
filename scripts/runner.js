// The firmware that runs any setup. Its sketch is made here from the same
// functions the page's sketches use (compose() in src/sim.js), so a setup does
// the same on a board as the sketch on show would. The setup is written to
// flash beside it: src/setup.js describes the layout.
import { BOARDS } from '../src/boards.js';
import { DEVICES, KINDS, LINKED, MAX_STEPS, MAX_TEXT, ORDERS, STEP } from '../src/setup.js';
import { PARTS } from '../src/parts.js';
import { READINGS, READS, partOf, readsOf } from '../src/readings.js';
import { BOUNCE, MATTER, MATTER_MAX, SHARE, SHOWS, blank, compose } from '../src/sim.js';

// Every function a chip's firmware needs, with the globals they use.
export function runner(chip, kind) {
  const radio = kind === 'radio', matter = kind === 'matter';
  const b = Object.values(BOARDS).find(x => x.chip === chip && x.bus.I2C && x.demo[0] !== null), { SDA, SCL } = b.bus.I2C;
  const bus = part => ({ ...blank(b.id), cfg: { [SDA]: { mode: 'bus', ...(part ? { part } : {}) }, [SCL]: { mode: 'bus' } } });
  const devices = DEVICES.map(k => ({ k, ...compose(bus(k === 'scan' ? null : k), true) }));
  const dht = compose({ ...blank(b.id), cfg: { [b.demo[1]]: { mode: 'input', pull: 'up', ext: 'open', part: 'dht22' } } }, true);
  const air = ['wifi', 'ble'].filter(k => radio && (k === 'wifi' || b.c.ble)).map(k => ({ k, ...compose({ ...blank(b.id), [k]: true }) }));
  const all = [...devices, dht, ...air], uniq = a => [...new Set(a)];
  // The scan names its pins, which here are only known once the setup is read.
  const fns = uniq(all.flatMap(x => x.fns)).map(f => f.replace(`Serial.println("Scanning I2C (SDA GPIO${SDA}, SCL GPIO${SCL})...");`, 'Serial.printf("Scanning I2C (SDA GPIO%d, SCL GPIO%d)...\\n", busSDA, busSCL);'));
  const vars = uniq(all.flatMap(x => x.vars)).filter(v => fns.some(f => new RegExp(`\\b${v.match(/(\w+)(?=\(| =|;)/)[1]}\\b`).test(f)) && !v.startsWith('DHT '));
  // After a part is read, anything that follows one of its readings is checked.
  const check = (read, pin = 0) => `check(${pin}, ${READS.indexOf(read)}, ${READINGS[read].value});`;
  const job = d => d.jobs[0][2][0].replace('();', ''), then = d => d.k === 'oled' ? 'drawScreen' : readsOf(d.k).length ? `${job(d)}Then` : job(d);
  const analog = READS.indexOf('analog-volts');
  const app = [['light', 'lights'], ['plug', 'plugs'], ['temp', 'temperatures'], ['hum', 'humidities']], is = k => KINDS.indexOf(k);
  const oled = devices.find(d => d.k === 'oled').setup.filter(l => !l.startsWith('Wire.begin('));
  const body = (a, pad) => a.map(l => pad + l).join('\n');
  const setupOf = k => air.find(a => a.k === k)?.setup ?? [], loopOf = k => air.find(a => a.k === k)?.loop ?? [];
  return `// Made by scripts/runner.js: change that, not this.
${uniq([...all.flatMap(x => x.top), ...(radio ? SHARE.top : []), ...(matter ? MATTER.top : []), '#include <SPI.h>', '#include <esp_partition.h>']).join('\n')}

struct __attribute__((packed)) Step { uint8_t op, pin; uint16_t a, b, c; };
struct Job { unsigned long every, last; void (*run)(); };

Step steps[${MAX_STEPS}];
bool lit[${MAX_STEPS}];
unsigned long since[${MAX_STEPS}];
DHT *dhts[${MAX_STEPS}];
int count = 0, jobCount = 0, busSDA = -1, busSCL = -1;
bool busy = false;
char running[${MAX_TEXT + 1}];
Job jobs[${DEVICES.length + 4}];

${vars.join('\n')}

${fns.join('\n\n')}
${radio ? `\n${[...SHARE.vars(MAX_STEPS), '', SHARE.fns.join('\n\n')].join('\n')}\n` : ''}${matter ? `
${[...app.map(([k, name]) => `${MATTER.type[k]} *${name}[${MATTER_MAX}];`), ...MATTER.vars(MATTER_MAX), '', [MATTER.follow, MATTER.temp, MATTER.hum, MATTER.say].join('\n\n')].join('\n')}\n` : ''}
int pinOr(uint16_t v) { return v == 0xFFFF ? -1 : v; }

void color(const Step &s, bool on) {
  int r = on ? s.a >> 8 : 0, g = on ? s.a & 255 : 0, b = on ? s.b >> 8 : 0;
  switch (s.b & 255) {
${ORDERS.map((o, i) => o ? `    case ${i}: rgbLedWriteOrdered(s.pin, LED_COLOR_ORDER_${o}, r, g, b); break;` : '').filter(Boolean).join('\n')}
    default: rgbLedWrite(s.pin, r, g, b);
  }
}

// The step that controls a motor's other direction, if this one controls a direction and something controls both. Or -1.
int otherWay(int i) {
  for (int k = 0; k < count; k++) if (steps[k].op == ${STEP.lock} && (steps[k].a == steps[i].pin || steps[k].b == steps[i].pin)) {
    int pin = steps[k].a == steps[i].pin ? steps[k].b : steps[k].a;
    for (int j = 0; j < count; j++) if ((steps[j].op == ${STEP.link} || steps[j].op == ${STEP.rule}) && steps[j].pin == pin) return j;
  }
  return -1;
}

// Switches an output that something controls. A motor's other direction goes off first.
void turn(int i, bool on) {
  const Step &link = steps[i], &s = steps[link.pin];
  if (on == lit[i]) return;
  int other = on ? otherWay(i) : -1;
  if (other >= 0) turn(other, false);
  lit[i] = on;
  if (s.op == ${STEP.rgb}) {
    color(s, on);
    if ((link.op == ${STEP.rule} ? link.c : link.a) & 2) color(steps[link.pin + 1], on);
  } else digitalWrite(s.pin, (on ? !s.a : s.a) ? HIGH : LOW);
  Serial.printf("GPIO%d switched %s\\n", s.pin, on ? "on" : "off");
}

// The levels in a rule are whole numbers. These turn them back into what a sensor reads, with an analog pin in mV.
const double scale[] = { ${READS.map(r => r === 'analog-volts' ? 1 : READINGS[r].scale).join(', ')} }, plus[] = { ${READS.map(r => READINGS[r].plus).join(', ')} };

// What the display shows, a row for each 'show' step, as the sketch keeps it.
float shown[${SHOWS}];
const char *const names[] = { ${READS.map(r => `"${READINGS[r].short}"`).join(', ')} }, *const units[] = { ${READS.map(r => `"${READINGS[r].u}"`).join(', ')} };
const char *const parts[] = { ${READS.map(r => `"${PARTS[partOf(r)]?.i2c ? PARTS[partOf(r)].name : ''}"`).join(', ')} };
const int places[] = { ${READS.map(r => READINGS[r].dp).join(', ')} };
void drawScreen() {
  int rows = 0, row = 0;
  for (int i = 0; i < count; i++) if (steps[i].op == ${STEP.show}) rows++;
  if (!rows) return drawDisplay();
  if (!displayReady) return;
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  for (int i = 0; i < count; i++) if (steps[i].op == ${STEP.show}) {
    const Step &s = steps[i];
    char from[12] = "";
    if (s.b && parts[s.a][0]) snprintf(from, sizeof(from), "%s", parts[s.a]);
    else if (s.b) snprintf(from, sizeof(from), "GPIO%d", s.pin);
    showReading(row * (rows > 2 ? 16 : 32), rows < 3, names[s.a], from, shown[row], places[s.a], units[s.a]);
    row++;
  }
  display.display();
}

// Keeps a reading for the display, and switches what follows it. With no answer three times in a row, it goes off.
void check(int pin, int reading, float value) {
  for (int i = 0, row = 0; i < count; i++) if (steps[i].op == ${STEP.show}) {
    if (steps[i].pin == pin && steps[i].a == reading) shown[row] = reading == ${READS.indexOf('analog-volts')} ? value / 1000.0 : value;
    row++;
  }
  for (int i = 0; i < count; i++) if (steps[i].op == ${STEP.sense} && steps[i].pin == pin && steps[i].a == reading) {
    for (int j = i + 1; j < count && steps[j].op == ${STEP.rule}; j++) {
      const Step &r = steps[j];
      if (isnan(value)) {
        if (since[j] < 3 && ++since[j] == 3) turn(j, false);
        continue;
      }
      since[j] = 0;
      float on = r.a / scale[reading] - plus[reading], off = r.b / scale[reading] - plus[reading];
      if (r.c & 1 ? value >= on : value <= on) {
        int other = otherWay(j);
        if (other < 0 || !lit[other]) turn(j, true);
      }
      else if (r.c & 1 ? value <= off : value >= off) turn(j, false);
    }
  }${matter ? `
  for (int i = 0; i < count; i++) if (steps[i].op == ${STEP.app} && steps[i].pin == pin && steps[i].b == reading) {
    if (steps[i].a == ${is('temp')}) tellTemperature(*temperatures[steps[i].c], value);
    if (steps[i].a == ${is('hum')}) tellHumidity(*humidities[steps[i].c], value);
  }` : ''}
}
${devices.filter(d => readsOf(d.k).length).map(d => `void ${then(d)}() { ${job(d)}(); ${readsOf(d.k).map(r => check(r)).join(' ')} }`).join('\n')}

void addJob(unsigned long every, void (*run)()) { jobs[jobCount++] = { every, 0, run }; }

void readPins() {
  for (int i = 0; i < count; i++) {
    if (steps[i].op == ${STEP.input}) Serial.printf("GPIO%d: %d\\n", steps[i].pin, digitalRead(steps[i].pin));
    if (steps[i].op == ${STEP.analog}) {
      int volts = analogReadMilliVolts(steps[i].pin);
      Serial.printf("GPIO%d: %d\\n", steps[i].pin, volts);
      check(steps[i].pin, ${analog}, volts);
    }
  }
}
void readDHTs() {
  for (int i = 0; i < count; i++) if (dhts[i]) {
    readDHT(*dhts[i], steps[i].pin);
    ${readsOf('dht22').map(r => check(r, 'steps[i].pin')).join(' ')}
  }
}
void sayRunning() { Serial.printf("Running: %s\\n", running); }
void sayEmpty() { Serial.println("There is no setup on this board. Put one on it at esp32visualiser.forgeandfigures.co.za"); }

// Reads the setup from flash. Returns false if there isn't a whole one there.
bool loadSetup() {
  const esp_partition_t *part = esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_SPIFFS, NULL);
  struct __attribute__((packed)) { char magic[4]; uint16_t steps, text; } head;
  if (!part || esp_partition_read(part, 0, &head, sizeof(head)) != ESP_OK) return false;
  if (memcmp(head.magic, "FFS1", 4) != 0 || head.steps > ${MAX_STEPS} || head.text > ${MAX_TEXT}) return false;
  uint32_t size = head.steps * sizeof(Step), expected;
  if (esp_partition_read(part, sizeof(head), steps, size) != ESP_OK) return false;
  if (esp_partition_read(part, sizeof(head) + size, running, head.text) != ESP_OK) return false;
  if (esp_partition_read(part, sizeof(head) + size + head.text, &expected, 4) != ESP_OK) return false;
  uint32_t crc = ~0u;
  auto add = [&crc](const void *data, size_t length) {
    for (const uint8_t *p = (const uint8_t *)data; length--; p++) {
      crc ^= *p;
      for (int i = 0; i < 8; i++) crc = crc >> 1 ^ (crc & 1 ? 0xEDB88320u : 0);
    }
  };
  add(&head, sizeof(head));
  add(steps, size);
  add(running, head.text);
  if (~crc != expected) return false;
  running[head.text] = 0;
  count = head.steps;
  return true;
}

void setup() {
  Serial.begin(115200);
  if (!loadSetup()) {
    addJob(2000, sayEmpty);
    return;
  }
  bool reads = false, sensors = false, settled = false${matter ? ', tells = false' : ''};
  for (float &value : shown) value = NAN;
  for (int i = 0; i < count; i++) {
    const Step &s = steps[i];
    switch (s.op) {
      case ${STEP.i2c}: busSDA = s.pin; busSCL = s.a; Wire.begin(busSDA, busSCL); break;
      case ${STEP.spi}: SPI.begin(s.pin, pinOr(s.a), pinOr(s.b), pinOr(s.c)); break;
      case ${STEP.uart}: Serial1.begin(115200, SERIAL_8N1, pinOr(s.a), pinOr(s.b)); break;
      case ${STEP.output}:
        pinMode(s.pin, OUTPUT);
        if (s.b) busy = true;
        else digitalWrite(s.pin, s.a ? HIGH : LOW);
        break;
      case ${STEP.motor}:
        for (int pin : { (int)s.pin, (int)s.a }) { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); }
        since[i] = 4;  // none of its steps yet
        busy = true;
        break;
      case ${STEP.load}: pinMode(s.pin, OUTPUT); digitalWrite(s.pin, LOW); busy = true; break;
      case ${STEP.rgb}:
        if (s.c && s.c != ${LINKED}) busy = true;
        else color(s, !s.c);
        break;
      case ${STEP.input}: pinMode(s.pin, s.a == 1 ? INPUT_PULLUP : s.a == 2 ? INPUT_PULLDOWN : INPUT); reads = true; break;
      case ${STEP.pwm}: ledcAttach(s.pin, s.a, s.b); ledcWrite(s.pin, s.c); break;
      case ${STEP.analog}: reads = true; break;
      case ${STEP.dht22}: dhts[i] = new DHT(s.pin, DHT22); dhts[i]->begin(); sensors = true; break;
      case ${STEP.control}:
        if (!settled) delay(10);
        settled = busy = true;
        lit[i] = digitalRead(s.pin) == (s.a ? LOW : HIGH);
        break;
      case ${STEP.link}: if (!(s.a & 1) && lit[s.c]) turn(i, true); break;
${air.map(a => `      case ${STEP[a.k]}:\n${body(setupOf(a.k), '        ')}\n        busy = true;\n        break;`).join('\n')}
${matter ? `      case ${STEP.app}: {
        uint8_t n = s.c;
        auto asks = [n](bool on) { asked[n] = on ? 2 : 1; return true; };
        if (s.a == ${is('light')}) { lights[n] = new MatterOnOffLight(); lights[n]->begin(true); lights[n]->onChange(asks); }
        if (s.a == ${is('plug')}) { plugs[n] = new MatterOnOffPlugin(); plugs[n]->begin(true); plugs[n]->onChange(asks); }
        if (s.a == ${is('temp')}) { temperatures[n] = new MatterTemperatureSensor(); temperatures[n]->begin(); }
        if (s.a == ${is('hum')}) { humidities[n] = new MatterHumiditySensor(); humidities[n]->begin(); }
        break;
      }
      case ${STEP.matter}:
        if (!s.pin) { ${MATTER.select}
          break;
        }
        Matter.begin();
        for (int n = 0; n < ${MATTER_MAX}; n++) {
          if (lights[n]) lights[n]->setOnOff(false);
          if (plugs[n]) plugs[n]->setOnOff(false);
        }
        tells = true;
        break;
` : ''}${radio ? `      case ${STEP.share}: if (!s.pin) ${SHARE.setup} break;\n` : ''}      case ${STEP.device}:
        if (s.pin == ${DEVICES.indexOf('oled')}) {
${body(oled, '          ')}
        }
        break;
    }
  }
  // The same jobs as the sketch, in the same order.
  if (reads) addJob(500, readPins);
  if (sensors) addJob(2500, readDHTs);
  for (int i = 0; i < count; i++) if (steps[i].op == ${STEP.device}) switch (steps[i].pin) {
${devices.map((d, i) => `    case ${i}: addJob(${d.jobs[0][0]}, ${then(d)}); break;`).join('\n')}
  }
${matter ? '  if (tells) addJob(5000, sayMatter);\n' : ''}  if (running[0]) addJob(1000, sayRunning);
}

void loop() {
  for (int i = 0; i < count; i++) {
    const Step &s = steps[i];
    if (s.op == ${STEP.load} && millis() / s.b % 2 != lit[i]) {
      lit[i] = !lit[i];
      digitalWrite(s.pin, lit[i] ? HIGH : LOW);
      Serial.printf("D4184 on GPIO%d: %s\\n", s.pin, lit[i] ? "ON" : "OFF");
    }
    if (s.op == ${STEP.motor} && millis() / s.b % 4 != since[i]) {
      since[i] = millis() / s.b % 4;
      digitalWrite(s.pin, since[i] == 0 ? HIGH : LOW);
      digitalWrite(s.a, since[i] == 2 ? HIGH : LOW);
      Serial.println(since[i] == 0 ? "Motor: forward" : since[i] == 2 ? "Motor: backward" : "Motor: stopped");
    }
    if (s.op == ${STEP.output} && s.b) digitalWrite(s.pin, (millis() / s.b % 2 ? !s.a : s.a) ? HIGH : LOW);
    if (s.op == ${STEP.rgb} && s.c && s.c != ${LINKED} && millis() / s.c % 2 == lit[i]) {
      lit[i] = !lit[i];
      color(s, lit[i]);
    }
    if (s.op == ${STEP.control}) {
      bool now = digitalRead(s.pin) == (s.a ? LOW : HIGH);
      if (now == lit[i]) since[i] = millis();
      else if (millis() - since[i] >= ${BOUNCE}) {
        lit[i] = now;
        for (int j = i + 1; j < count && steps[j].op == ${STEP.link}; j++) {
          if (steps[j].a & 1) { if (now) turn(j, !lit[j]); }
          else if (now || !steps[j].b) turn(j, now);
          else since[j] = millis();
        }
      }
    }
    if (s.op == ${STEP.link} && s.b && lit[i] && !lit[s.c] && millis() - since[i] >= s.b * 1000UL) turn(i, false);
${matter ? `    if (s.op == ${STEP.app} && s.a < ${is('temp')}) {
      bool on = s.a == ${is('light')} ? follow(*lights[s.c], s.c, lit[s.b]) : follow(*plugs[s.c], s.c, lit[s.b]);
      if (on != lit[s.b]) turn(s.b, on);
    }
` : ''}${radio ? `    if (s.op == ${STEP.share} && share(s.pin, lit[s.a]) != lit[s.a]) turn(s.a, !lit[s.a]);\n` : ''}${air.map(a => `    if (s.op == ${STEP[a.k]}) ${loopOf(a.k)[0]}`).join('\n')}
  }
  if (jobCount == 1 && !busy) {
    jobs[0].run();
    delay(jobs[0].every);
  } else for (int i = 0; i < jobCount; i++) {
    if (millis() - jobs[i].last >= jobs[i].every) {
      jobs[i].last = millis();
      jobs[i].run();
    }
  }
}
`;
}
