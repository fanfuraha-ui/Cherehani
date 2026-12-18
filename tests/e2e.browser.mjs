// End-to-end walk through the app in a phone-sized Chrome, with a fake speech
// recogniser. Needs: npx http-server app -p 8088, and playwright installed.
// Usage: node tests/e2e.browser.mjs   (screenshots go to ./screenshots)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
// Fake speech recogniser that "hears" a Swahili sentence.
await ctx.addInitScript(() => {
  window.webkitSpeechRecognition = class {
    start() {
      const phrase = window.__say || 'sindano inavunjika kila mara';
      setTimeout(() => this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: phrase.split(' ').slice(0, 2).join(' ') }], { isFinal: false })] }), 300);
      setTimeout(() => this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: phrase }], { isFinal: true })] }), 700);
      setTimeout(() => this.onend(), 800);
    }
    stop() { this.onend && this.onend(); }
  };
  window.SpeechRecognition = window.webkitSpeechRecognition;
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
let n = 0;
const shot = async (name) => { await page.evaluate(() => { document.getElementById('toast').hidden = true; }); return page.screenshot({ path: `screenshots/${String(++n).padStart(2, '0')}-${name}.png` }); };
const click = (sel) => page.locator(sel).first().click();

await page.goto('http://localhost:8088/');
await page.waitForSelector('[data-a=setLang]');
await shot('language');
await click('[data-a=setLang][data-v=sw]');
await shot('home-sw');
await click('[data-a=startReport]');
await page.waitForSelector('[data-a=saveMachine]');
await click('[data-a=newType][data-v=industrial_lockstitch]');
await page.fill('#mlabel', 'Juki 1');
await shot('add-machine');
await click('[data-a=saveMachine]');
await page.waitForSelector('.mic');
await shot('speak');
await click('[data-a=listen]');
await page.waitForSelector('.card.match', { timeout: 5000 });
await shot('match-result');
console.log('match:', await page.locator('.card.match h2').innerText());
await click('[data-a=confirmFault]');
await shot('when-stopped');
await click('[data-a=stopped][data-v=hourAgo]');
await page.waitForSelector('.card.step');
await shot('guide-step1');
for (let i = 0; i < 3; i++) await click('[data-a=nextStep]');
await shot('guide-last');
await click('[data-a=stillBroken]');
await page.waitForSelector('.supplier');
await shot('parts-suppliers');
await click('[data-a=callSupplier]');
console.log('toast:', await page.locator('#toast').innerText());
await click('[data-a=markFixed]');
await page.waitForSelector('[data-a=startReport]');

// Second report in English via typing; same fault -> repeat flag
await click('[data-a=toggleLang]');
await click('[data-a=startReport]');
await page.waitForSelector('.mic');
await click('[data-a=nav][data-v=typeFault]');
await page.fill('#ftext', 'my needle broke again');
await shot('type-en');
await click('[data-a=submitText]');
console.log('match2:', await page.locator('.card.match h2').innerText());
await click('[data-a=confirmFault]');
await click('[data-a=stopped][data-v=justNow]');
await click('[data-a=markFixed]');

// Picker path + offline status
await ctx.setOffline(true);
await page.evaluate(() => window.dispatchEvent(new Event('offline')));
await click('[data-a=startReport]');
await click('[data-a=nav][data-v=picker]');
await shot('picker');
await click('[data-a=pickFault][data-v=F08]');
await click('[data-a=stopped][data-v=thisMorning]');
await click('[data-a=back]');
await ctx.setOffline(false);

await click('[data-a=nav][data-v=machines]');
await shot('machines');
await click('[data-a=machineHistory]');
await shot('history-repeat');
console.log('repeat alert:', await page.locator('.alert').count());
console.log('history rows:', await page.locator('.row.log').count());
console.log('status:', await page.locator('#status').innerText());

// Reload: data must persist (IndexedDB) and service worker should register
await page.reload();
await page.waitForSelector('[data-a=startReport]');
console.log('after reload logs:', await page.evaluate(() => window.jkmd.state.logs.length), 'outbox:', await page.evaluate(async () => (await new Promise(r => { const q = indexedDB.open('jkmd'); q.onsuccess = () => { const t = q.result.transaction('outbox').objectStore('outbox').count(); t.onsuccess = () => r(t.result); }; }))));
await page.waitForTimeout(1500);
console.log('sw:', await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())));
// Offline reload from service-worker cache
await ctx.setOffline(true);
await page.reload().catch((e) => console.log('offline reload err', e.message));
console.log('offline boot ok:', await page.waitForSelector('[data-a=startReport]', { timeout: 5000 }).then(() => true, () => false));
await ctx.setOffline(false);
// help screen
await click('[data-a=nav][data-v=help]');
await shot('help');
console.log('errors:', errors);
await browser.close();
