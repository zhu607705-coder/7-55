import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

// Run against a real served export. No user-agent overrides, fullscreen mocks or game-state writes.
const { chromium, firefox, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.GODOT_WEB_URL || 'http://127.0.0.1:8641/';
const output = process.env.GODOT_WEB_OUTPUT || 'godot_native/exports/verification/web-display';
const profiles = [
  ['chromium-desktop', chromium, 1280, 720, false],
  ['chromium-phone', chromium, 390, 844, true],
  ['firefox-phone', firefox, 390, 844, true],
  ['webkit-small-phone', webkit, 375, 667, true],
  ['webkit-tablet', webkit, 820, 1180, true],
];
await fs.mkdir(output, { recursive: true });
const results = [];
for (const [name, engine, width, height, touch] of profiles) {
  const options = engine === chromium ? {channel:'chrome', args:['--mute-audio']} :
    engine === firefox ? {firefoxUserPrefs:{'media.volume_scale':'0.0'}} : {};
  const browser = await engine.launch({headless:true, ...options});
  try {
    const page = await browser.newPage({ viewport:{width,height}, hasTouch:touch, deviceScaleFactor:1,
      ...(engine === firefox ? {} : {isMobile:touch}) });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url, {waitUntil:'domcontentloaded'});
    const start = page.locator('#start-game');
    await start.waitFor({timeout:90000});
    const before = await page.evaluate(async () => {
      const manifestUrl = document.querySelector('link[rel="manifest"]').href;
      const app = await (await fetch(manifestUrl)).json();
      const launch = new URL(app.start_url,manifestUrl).href;
      return {button:document.querySelector('#start-game').textContent, hint:!document.querySelector('#home-screen-tip').hidden,
        launch, expectedLaunch:new URL('.',location.href).href, display:app.display};
    });
    assert.equal(before.launch,before.expectedLaunch,'Home Screen must start at the current public entry');
    assert.equal(before.display,'fullscreen');
    await page.screenshot({path:path.join(output,name+'-entry.png')});
    if (touch) await start.tap(); else await start.click();
    await page.waitForFunction(()=>document.documentElement.dataset.bootState==='running',null,{timeout:90000});
    const fullscreen = await page.evaluate(()=>(document.fullscreenElement || document.webkitFullscreenElement) === document.documentElement);
    if (!touch) assert.equal(fullscreen,false,'A desktop mouse start stays windowed');
    if (touch && before.button==='全屏进入') assert.equal(fullscreen,true,'A positive fullscreen case needs an actual browser grant');
    if (touch && before.hint) assert.equal(fullscreen,false,'Unsupported browsers use the visible window');
    async function geometry() {
      await page.waitForFunction(()=>{const r=document.querySelector('#canvas').getBoundingClientRect();return r.width===innerWidth && r.height===innerHeight;});
      return page.evaluate(()=>({width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight}));
    }
    const initial = await geometry();
    assert(!initial.overflow);
    await page.screenshot({path:path.join(output,name+'-game.png')});
    let landscape;
    if (touch) {
      await page.setViewportSize({width:height,height:width});
      landscape = await geometry(); assert(!landscape.overflow);
    }
    assert.deepEqual(errors,[]);
    results.push({name,engine:engine.name(),version:browser.version(),touch,viewport:{width,height},before,fullscreen,initial,landscape});
    console.log(name, fullscreen ? 'document fullscreen' : 'browser window', '— PASS');
  } finally { await browser.close(); }
}
await fs.writeFile(path.join(output,'display-results.json'),JSON.stringify({url,results},null,2)+'\n');
