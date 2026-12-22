// Pairing a board that runs Matter with a smart home app. The firmware keeps Espressif's
// test identity (vendor 0xFFF1, product 0x8000, passcode 20202021, discriminator 0xF00), so
// the code is the same on every board and the page can show it without asking the board.
// assets/matter-qr.svg is QR drawn as a QR code; test/matter.test.js works QR out again.
export const CODE = '3497-011-2332';
export const QR = 'MT:Y.K90GSY00KA0648G00';

// Where each app stands with a test device, from Google's, Amazon's and Home Assistant's own
// pages (see docs/superpowers/specs/2026-12-22-matter-design.md). Google Home is the one we've paired a real
// board with (2026-12-22), and it didn't need the Developer Console project that Google's page asks for.
export const pairing = `<div class="pair"><img src="/assets/matter-qr.svg" alt="Matter pairing code, to scan with your app" width="148" height="148"><p><b>Add it to your app.</b> Choose to add a device or accessory, then scan this or type <b>${CODE}</b>. Keep your phone near the board, on the 2.4 GHz Wi-Fi it should join.</p></div>
<ul class="plain">
<li><b>Apple Home</b> says it’s uncertified. Choose “Add Anyway”.</li>
<li><b>Google Home</b> can add it from its app, with nothing to set up first. When it says “Uncertified device”, choose “Set up anyway”. We’ve tried this one. If yours refuses it, follow <a href="https://developers.home.google.com/matter/integration/pair" target="_blank" rel="noopener">Google’s steps for test devices</a>.
<details><summary>Watch it work with Google Home</summary><video src="/assets/matter-google-home.mp4" poster="/assets/matter-google-home.webp" width="240" height="508" controls muted playsinline preload="none" aria-label="Screen recording of an Android phone pairing a board"></video><p class="small">A real board, flashed from this page, on an Android phone (31 seconds, no sound). It scans the code, chooses “Set up anyway”, then switches the board on and off from the app. The waiting and the private parts are cut out.</p>
<video src="/assets/matter-light-board.mp4" poster="/assets/matter-light-board.webp" width="240" height="240" controls muted playsinline preload="none" aria-label="An ESP32-C3 SuperMini’s blue LED going on and off"></video><p class="small">The Matter light on an ESP32-C3 SuperMini, with its blue LED switched from Google Home (16 seconds, no sound). The red LED only shows it has power.</p></details></li>
<li><b>Home Assistant</b> adds it from its phone app. If it’s refused, turn on “Enable test-net DCL usage” in the Matter Server’s settings.</li>
<li><b>Alexa</b> may refuse it. Amazon doesn’t say how it treats test devices.</li>
</ul>
<p class="small">Every board flashed from here has the same code, so pair one at a time. It can only be paired for a few minutes after it starts: press reset to try again. Removing it in the app, or flashing it again, makes it forget your home. We’ve only paired a real board with Google Home so far, so tell us if a step is different in another app.</p>`;
