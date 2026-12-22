// Pairing a board that runs Matter with a smart home app. The firmware keeps Espressif's
// test identity (vendor 0xFFF1, product 0x8000, passcode 20202021, discriminator 0xF00), so
// the code is the same on every board and the page can show it without asking the board.
// assets/matter-qr.svg is QR drawn as a QR code; test/matter.test.js works QR out again.
export const CODE = '3497-011-2332';
export const QR = 'MT:Y.K90GSY00KA0648G00';

// Where each app stands with a test device, from Google's, Amazon's and Home Assistant's own
// pages (see docs/superpowers/specs/2026-12-22-matter-design.md). Nobody has paired one of these yet.
export const pairing = `<div class="pair"><img src="/assets/matter-qr.svg" alt="Matter pairing code, to scan with your app" width="148" height="148"><p><b>Add it to your app.</b> Choose to add a device or accessory, then scan this or type <b>${CODE}</b>. Keep your phone near the board, on the 2.4 GHz Wi-Fi it should join.</p></div>
<ul class="plain">
<li><b>Apple Home</b> says it’s uncertified. Choose “Add Anyway”.</li>
<li><b>Google Home</b> needs a step first: make a project in the <a href="https://console.home.google.com/" target="_blank" rel="noopener">Google Home Developer Console</a> with your own Google account, with a Matter integration for vendor ID 0xFFF1 and product ID 0x8000.</li>
<li><b>Home Assistant</b> adds it from its phone app. If it’s refused, turn on “Enable test-net DCL usage” in the Matter Server’s settings. On an Android phone, do Google’s step too.</li>
<li><b>Alexa</b> may refuse it. Amazon doesn’t say how it treats test devices.</li>
</ul>
<p class="small">Every board flashed from here has the same code, so pair one at a time. It can only be paired for a few minutes after it starts: press reset to try again. Removing it in the app, or flashing it again, makes it forget your home. We haven’t paired a real board with these yet, so tell us if a step is different.</p>`;
