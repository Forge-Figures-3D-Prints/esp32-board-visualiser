// A pretend Arduino for scripts/compare.js. Every call that would reach a pin, a
// bus or the serial port is printed with the time, and time only moves when the
// sketch waits or loops.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#define HIGH 1
#define LOW 0
#define OUTPUT 3
#define INPUT 1
#define INPUT_PULLUP 5
#define INPUT_PULLDOWN 9
#define SERIAL_8N1 0x800001c
inline unsigned long now_ = 0;
inline bool answers_ = getenv("ANSWERS") != nullptr;
inline unsigned long millis() { return now_; }
inline void delay(unsigned long ms) { now_ += ms; }
inline void note(const char *f, ...) { va_list a; va_start(a, f); printf("%lu ", now_); vprintf(f, a); printf("\n"); va_end(a); }
inline void pinMode(int p, int m) { note("pinMode %d %d", p, m); }
// A blinking pin is written on every loop, so only changes count.
inline void digitalWrite(int p, int v) { static int last[64]; if (last[p] != v + 1) note("write %d %d", p, v); last[p] = v + 1; }
// Every input changes every 700 ms, and flickers for the first 12 as a button does, until
// 14 seconds in. Then it stays put, long enough for an output to time out.
// They're read on every loop, so only changes count.
inline int digitalRead(int p) { static int last[64]; unsigned long t = std::min(now_, 14100ul); int v = (t / 700 + p) % 2 ^ (t % 700 < 12 && t % 3 == 1); if (last[p] != v + 1) note("read %d %d", p, v); last[p] = v + 1; return v; }
inline uint32_t analogReadMilliVolts(int p) { note("analog %d", p); return (now_ + p * 37) % 3300; }
inline bool ledcAttach(int p, uint32_t f, int b) { note("ledcAttach %d %u %d", p, f, b); return true; }
inline bool ledcWrite(int p, uint32_t d) { note("ledcWrite %d %u", p, d); return true; }
enum { LED_COLOR_ORDER_RGB, LED_COLOR_ORDER_GRB };
inline void rgbLedWriteOrdered(int p, int o, int r, int g, int b) { note("rgb %d order %d: %d %d %d", p, o, r, g, b); }
inline void rgbLedWrite(int p, int r, int g, int b) { rgbLedWriteOrdered(p, LED_COLOR_ORDER_GRB, r, g, b); }
struct Printer {
  const char *name;
  void begin(unsigned long baud, int mode = 0, int rx = -2, int tx = -2) { note("%s.begin %lu %d %d %d", name, baud, mode, rx, tx); }
  void print(const char *t) { note("%s: %s", name, t); }
  void println(const char *t) { note("%s: %s", name, t); }
  void printf(const char *f, ...) { char t[2000]; va_list a; va_start(a, f); vsnprintf(t, sizeof t, f, a); va_end(a); if (*t && t[strlen(t) - 1] == '\n') t[strlen(t) - 1] = 0; note("%s: %s", name, t); }
};
inline Printer Serial{"Serial"}, Serial1{"Serial1"};
struct Text : std::string { using std::string::string; Text(std::string s) : std::string(s) {} };
struct TwoWire {
  int to = 0;
  void begin(int a, int b) { note("Wire.begin %d %d", a, b); }
  void beginTransmission(int a) { to = a; note("to %d", a); }
  void write(int v) { note("send %d", v); }
  int endTransmission(bool stop = true) { note("end %d", stop); return answers_ && to > 8 && now_ % 20000 < 13000 ? 0 : 2; }
  int requestFrom(int a, int n) { note("ask %d %d", a, n); return answers_ ? n : 0; }
  int read() { static int v = 3; return v = (v * 73 + 41) & 127; }
};
inline TwoWire Wire;
struct SPIClass { void begin(int a, int b, int c, int d) { note("SPI.begin %d %d %d %d", a, b, c, d); } };
inline SPIClass SPI;
// Up and down between two levels every 10 seconds, so a rule switches both ways. The sensors
// then stop answering for long enough to switch what follows them off.
inline float wave_(float a, float b) { float t = now_ % 10000 / 5000.0f; return a + (b - a) * (t < 1 ? t : 2 - t); }
enum { DHT22 = 22 };
struct DHT { int p; DHT(int pin, int) : p(pin) {} void begin() { note("dht %d", p); } bool ok() { return answers_ && now_ % 24000 < 15000; } float readHumidity() { return ok() ? wave_(40, 60) : NAN; } float readTemperature() { return ok() ? wave_(20, 30) : NAN; } };
struct Adafruit_BME280 { bool ok() { return answers_ && now_ % 24000 < 15000; } bool begin(int a) { note("bme %d", a); return ok(); } float readTemperature() { return ok() ? wave_(20, 30) : NAN; } float readHumidity() { return wave_(40, 60); } float readPressure() { return 101300; } };
enum { SSD1306_WHITE = 1, SSD1306_SWITCHCAPVCC = 2 };
struct Adafruit_SSD1306 : Printer {
  Adafruit_SSD1306(int, int, TwoWire *, int) : Printer{"oled"} {}
  bool begin(int, int) { note("oled.begin"); return true; }
  void clearDisplay() {} void setTextColor(int) {} void setTextSize(int n) { note("size %d", n); } void setCursor(int x, int y) { note("at %d %d", x, y); } void display() { note("show"); }
};
enum { WIFI_IF_STA = 0, WIFI_STA = 1, WIFI_SCAN_RUNNING = -1 };
struct WiFiClass {
  unsigned long at = 0; bool going = false;
  struct { bool started() { return true; } } STA; void setChannel(int c) { note("wifi channel %d", c); }
  void mode(int m) { note("wifi %d", m); } int scanComplete() { return !going ? -2 : now_ - at < 2000 ? -1 : answers_ ? 2 : 0; } void scanDelete() { going = false; note("wifi done"); }
  void scanNetworks(bool b) { at = now_; going = true; note("wifi scan %d", b); } int RSSI(int i) { return -40 - i * 25; } Text SSID(int i) { return i ? Text("two") : Text("one"); } int channel(int i) { return i + 1; }
};
inline WiFiClass WiFi;
struct BLEAdvertisedDevice { int i; int getRSSI() const { return -50 - i * 9 % 40; } struct A { int i; Text toString() const { return Text("aa:bb:0") + std::to_string(i); } }; A getAddress() const { return {i}; } bool haveName() const { return i % 2; } Text getName() const { return Text("device"); } };
inline unsigned long bleAt_ = 0;
struct BLEScan {
  using Results = std::vector<BLEAdvertisedDevice>;
  void setActiveScan(bool b) { note("ble active %d", b); } void setFilterDuplicates(bool b) { note("ble filter %d", b); }
  bool isScanning() { return bleAt_ && now_ - bleAt_ < 4000; } void start(int ms) { bleAt_ = now_ + 1; note("ble scan %d", ms); }
  Results getResults() { Results r; if (answers_) for (int i = 0; i < 18; i++) r.push_back({i}); return r; }
};
struct BLEClass { void begin() { note("ble"); } BLEScan getScan() { return {}; } };
inline BLEClass BLE;
// The data partition is the file named in SETUP.
struct esp_partition_t { int x; };
enum { ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_SPIFFS, ESP_OK = 0 };
// Matter, with an app that joins after 8 seconds, asks for something every 1.9, and hears back. As
// in the real library, a change made here goes through the same call as one from the app. At 25.5 it leaves.
#include <atomic>
#include <functional>
enum { MATTER_NETWORK_WIFI = 1 };
inline int things_ = 0;
struct OnOff_ {
  int n = things_++; bool on = false; const char *name; std::function<bool(bool)> asks;
  OnOff_(const char *k) : name(k) {}
  void begin(bool v) { on = v; note("matter %d is a %s", n, name); }
  void onChange(std::function<bool(bool)> f);
  void setOnOff(bool v) { if (on == v) return; on = v; note("app hears %d %d", n, v); if (asks) asks(v); }
};
inline std::vector<OnOff_ *> onoffs_;
inline void OnOff_::onChange(std::function<bool(bool)> f) { asks = f; onoffs_.push_back(this); }
struct MatterOnOffLight : OnOff_ { MatterOnOffLight() : OnOff_("light") {} };
struct MatterOnOffPlugin : OnOff_ { MatterOnOffPlugin() : OnOff_("plug") {} };
struct MatterTemperatureSensor { int n = things_++; void begin() { note("matter %d is a temperature", n); } void setTemperature(double v) { note("app hears %d %.2f", n, v); } };
struct MatterHumiditySensor { int n = things_++; void begin() { note("matter %d is a humidity", n); } void setHumidity(double v) { note("app hears %d %.2f", n, v); } };
struct ArduinoMatter {
  void selectNetwork(int k) { note("matter on %d", k); } void begin() { note("matter starts"); } bool isStackStarted() { return true; }
  bool isDeviceCommissioned() { return answers_ && now_ >= 8000 && now_ < 25500; } bool isDeviceConnected() { return now_ > 12000; }
  Text getManualPairingCode() { return Text("34970112332"); }
};
inline ArduinoMatter Matter;
struct EspClass { void restart() { note("restart"); fflush(stdout); _Exit(0); } };
inline EspClass ESP;
inline void app_() {
  if (onoffs_.empty() || !Matter.isDeviceCommissioned() || now_ % 1900 != 1899) return;
  int n = now_ / 1900; OnOff_ &x = *onoffs_[n % onoffs_.size()]; bool on = n / 2 % 2;
  note("app asks %d %d", x.n, on);
  if (x.asks && x.asks(on)) x.on = on;
}
// Another board says something every 1.7 seconds. Some of it isn't for this sketch.
struct esp_now_recv_info_t { int x; };
struct esp_now_peer_info_t { uint8_t peer_addr[6]; int channel, ifidx; };
using esp_now_recv_cb_t = void (*)(const esp_now_recv_info_t *, const uint8_t *, int);
inline esp_now_recv_cb_t hears_ = nullptr;
inline int esp_now_init() { note("now start"); return ESP_OK; }
inline int esp_now_register_recv_cb(esp_now_recv_cb_t f) { hears_ = f; return ESP_OK; }
inline int esp_now_add_peer(const esp_now_peer_info_t *p) { note("now peer %d channel %d", p->peer_addr[5], p->channel); return ESP_OK; }
inline int esp_now_send(const uint8_t *, const uint8_t *m, size_t n) { note("now send %d: %d %d", (int)n, m[4], m[5]); return ESP_OK; }
inline void hear_() {
  if (!hears_ || !answers_ || now_ % 1700 != 1699) return;
  int n = now_ / 1700;
  uint8_t m[6] = { 'F', 'F', 'N', (uint8_t)(n % 5 == 4 ? '2' : '1'), (uint8_t)(n % 3), (uint8_t)(n / 3 % 2) };
  hears_(nullptr, m, n % 7 == 6 ? 5 : 6);
}
inline const esp_partition_t *esp_partition_find_first(int, int, const char *) { static esp_partition_t p; return &p; }
inline int esp_partition_read(const esp_partition_t *, size_t at, void *to, size_t n) {
  memset(to, 0xff, n);
  if (FILE *f = fopen(getenv("SETUP") ? getenv("SETUP") : "", "rb")) { fseek(f, at, SEEK_SET); (void)!fread(to, 1, n, f); fclose(f); }
  return ESP_OK;
}
void setup();
void loop();
int main() { setup(); while (now_ < 26000) { hear_(); app_(); loop(); now_++; } }
