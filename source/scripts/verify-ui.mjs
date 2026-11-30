import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const prefix = '/fool-me-once/';
const alternatePrefix = '/pages-subpath-check/';
const siteRoot = resolve(process.argv[2] ?? '..');
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    const mount = [prefix, alternatePrefix].find(candidate => pathname.startsWith(candidate));
    if (!mount) throw new Error('Outside repository path');
    const file = resolve(siteRoot, pathname.slice(mount.length) || 'index.html');
    if (!file.startsWith(siteRoot + sep)) throw new Error('Outside site directory');
    const info = await stat(file);
    if (!info.isFile()) throw new Error('Missing file');
    response.writeHead(200, {
      'Content-Type': contentTypes[extname(file)] || 'application/octet-stream',
      'Content-Length': info.size,
    });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
const origin = `http://127.0.0.1:${server.address().port}`;
const url = origin + prefix;
const screens = resolve(siteRoot, 'screens');

async function restrictNetwork(context, siteUrl) {
  await context.route('**/*', route => {
    const request = route.request();
    return request.url().startsWith(siteUrl) && request.method() === 'GET' && request.postData() === null
      ? route.continue()
      : route.abort('blockedbyclient');
  });
}

async function tabTo(page, locator) {
  for (let step = 0; step < 55; step += 1) {
    if (await locator.evaluate(element => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Could not reach ${locator} with Tab`);
}

async function assertFocus(locator, radio = false) {
  const focus = await locator.evaluate((element, isRadio) => {
    const marked = isRadio ? element.nextElementSibling : element;
    const style = getComputedStyle(marked);
    return {
      focused: element === document.activeElement,
      width: parseFloat(style.outlineWidth),
      offset: parseFloat(style.outlineOffset),
      style: style.outlineStyle,
    };
  }, radio);
  assert.ok(focus.focused && focus.width >= 3 && focus.offset >= 2 && focus.style === 'solid',
    JSON.stringify(focus));
}

async function submit(page, expected) {
  await tabTo(page, page.locator('#run'));
  await assertFocus(page.locator('#run'));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /^(Positive |Negative |Test failed)/.test(
    document.getElementById('ai-result').textContent), null, { timeout: 90_000 });
  const result = await page.locator('#ai-result').textContent();
  if (expected instanceof RegExp) assert.match(result, expected);
  else assert.equal(result, expected);
}

async function contrast(page) {
  const check = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    function rgba(color) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data);
    }
    function lightness([r, g, b]) {
      const linear = [r, g, b].map(channel => {
        const fraction = channel / 255;
        return fraction <= 0.04045 ? fraction / 12.92 : ((fraction + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    }
    function background(element) {
      for (let node = element; node; node = node.parentElement) {
        const channels = rgba(getComputedStyle(node).backgroundColor);
        if (channels[3] === 255) return channels;
      }
      throw new Error('No opaque background for ' + element.outerHTML);
    }
    function ratio(foreground, behind) {
      const shades = [lightness(foreground), lightness(behind)].sort((a, b) => b - a);
      return (shades[0] + 0.05) / (shades[1] + 0.05);
    }
    const samples = [];
    function add(element, color, text) {
      const foreground = rgba(color);
      if (foreground[3] !== 255) throw new Error('Translucent foreground for ' + text);
      samples.push({ text, ratio: ratio(foreground, background(element)) });
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const element = text.parentElement;
      if (!text.textContent.trim() || !element.getClientRects().length
          || element.closest('.sr-only, script, [hidden]')) continue;
      add(element, getComputedStyle(element).color, text.textContent.trim());
    }
    const field = document.querySelector('#sentence');
    add(field, getComputedStyle(field, field.value ? null : '::placeholder').color,
      field.value || field.placeholder);
    const pageStyles = getComputedStyle(document.documentElement);
    const theme = token => rgba(pageStyles.getPropertyValue(token));
    const nonTextPairs = [
      ['Focus outline against page', '--focus', '--paper'],
      ['Focus outline against darkest word tile', '--focus', '--tile-strong'],
      ['Focus inset against selected word tile', '--white', '--ink'],
      ['Control border against page', '--control-line', '--paper'],
      ['Control border against control fill', '--control-line', '--white'],
      ['Word tile border against darkest tile', '--line', '--tile-strong'],
      ['Input border against field fill', '--line', '--white'],
      ['Primary control fill against page', '--ink', '--paper'],
    ];
    const nonText = nonTextPairs.map(([element, foreground, behind]) => ({
      element, ratio: ratio(theme(foreground), theme(behind)),
    })).sort((a, b) => a.ratio - b.ratio);
    return {
      count: samples.length,
      minimum: samples.sort((a, b) => a.ratio - b.ratio)[0],
      darkestTileText: ratio(theme('--ink'), theme('--tile-strong')),
      nonText,
    };
  });
  assert.ok(check.minimum.ratio >= 4.5, JSON.stringify(check));
  assert.ok(check.darkestTileText >= 4.5, JSON.stringify(check));
  assert.ok(check.nonText[0].ratio >= 3, JSON.stringify(check));
  return check;
}

async function verifyView(browser, size) {
  const { name, width, height, mobile } = size;
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: 1,
  });
  try {
    await restrictNetwork(context, url);
    const requests = [];
    const errors = [];
    context.on('request', request => requests.push({
      url: request.url(),
      method: request.method(),
      hasBody: request.postData() !== null,
    }));
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()); });

    await page.goto(url, { waitUntil: 'networkidle' });
    const assetRefs = await page.locator('[src], [href]').evaluateAll(elements =>
      elements.flatMap(element => [element.getAttribute('src'), element.getAttribute('href')])
        .filter(ref => ref && !ref.startsWith('data:')));
    assert.ok(assetRefs.length >= 3);
    assert.ok(assetRefs.every(ref => !/^(?:[a-z][a-z\d+.-]*:|[/\\])/i.test(ref)), assetRefs.join(', '));
    const sentence = page.getByRole('textbox', { name: 'Your sentence' });
    const example = page.getByRole('button', { name: 'Load an example' });
    const positive = page.getByRole('radio', { name: 'Positive' });
    const negative = page.getByRole('radio', { name: 'Negative' });
    const reset = page.getByRole('button', { name: 'Reset score' });
    const run = page.getByRole('button', { name: 'Test it' });
    const say = page.getByRole('button', { name: /^Remove say, word 4 of 8/ });
    const score = page.locator('#points');
    const without = page.locator('#without-result');

    assert.equal(await sentence.inputValue(), '');
    assert.equal(await positive.isChecked(), false);
    assert.equal(await negative.isChecked(), false);
    assert.equal(await page.locator('#ai-result').textContent(), 'Awaiting test');
    assert.equal(await page.locator('.privacy').textContent(),
      'Runs in your browser. No sign-up, no key — your data never leaves your device.');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    const initialContrast = await contrast(page);
    await page.screenshot({ path: resolve(screens, `${name}-initial.png`), animations: 'disabled' });

    await tabTo(page, example);
    await assertFocus(example);
    await page.keyboard.press('Space');
    assert.equal(await sentence.inputValue(), 'I would never say I enjoy this crew.');
    assert.match(await page.locator('#input-hint').textContent(), /CheckList example · Choose Negative/);
    assert.equal(await positive.isChecked(), false);
    assert.equal(await negative.isChecked(), false);
    assert.equal(await page.locator('#words li').count(), 8);
    assert.equal(await page.locator('#words button').count(), 0);
    const draftContrast = await contrast(page);

    await tabTo(page, positive);
    await assertFocus(positive, true);
    await page.keyboard.press('Space');
    assert.equal(await positive.isChecked(), true);
    await page.keyboard.press('ArrowRight');
    assert.equal(await negative.isChecked(), true);
    await assertFocus(negative, true);
    await submit(page, 'Positive 99.6%');
    assert.equal(await score.textContent(), '1');
    assert.equal(await page.locator('#score-feedback').textContent(), '+1 point');
    assert.equal(await page.locator('#original-result').textContent(), 'Positive 99.6%');
    assert.equal(await without.textContent(), 'Select a word above');
    assert.equal(await page.locator('#words li').count(), 8);
    assert.equal(await say.locator('.word-change').textContent(), '−93.7 pp');
    assert.match(await page.locator('#announcement').textContent(), /earned one point/);
    const resultContrast = await contrast(page);
    await tabTo(page, say);
    await page.keyboard.press('Enter');
    await assertFocus(say);
    assert.equal(await say.getAttribute('aria-pressed'), 'true');
    assert.equal(await without.textContent(), 'Negative 94.2%');
    assert.match(await page.locator('#without-text').textContent(), /I would never\s+I enjoy this crew\./);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    const selectedContrast = await contrast(page);
    await page.evaluate(() => scrollTo(0, 0));
    const comparisonBottom = await page.locator('#without-text').evaluate(element =>
      element.getBoundingClientRect().bottom);
    assert.ok(comparisonBottom <= height, `Comparison ends at ${comparisonBottom}px on ${name}`);
    await page.screenshot({ path: resolve(screens, `${name}-result.png`), animations: 'disabled' });
    await page.keyboard.press('Space');
    assert.equal(await say.getAttribute('aria-pressed'), 'false');
    assert.equal(await without.textContent(), 'Select a word above');

    if (!mobile) {
      await submit(page, 'Positive 99.6%');
      assert.equal(await score.textContent(), '1');
      assert.match(await page.locator('#form-message').textContent(), /already tested/);

      await tabTo(page, reset);
      await page.keyboard.press('Enter');
      assert.equal(await score.textContent(), '0');
      await tabTo(page, negative);
      await page.keyboard.press('ArrowLeft');
      assert.equal(await positive.isChecked(), true);
      assert.equal(await page.locator('#ai-result').textContent(), 'Awaiting test');
      await submit(page, 'Positive 99.6%');
      assert.equal(await score.textContent(), '0');
      assert.match(await page.locator('#announcement').textContent(), /Labels match/);

      await tabTo(page, page.getByRole('button', { name: 'Next example' }));
      await page.keyboard.press('Space');
      assert.match(await page.locator('#input-hint').textContent(), /BESSTIE/);
      assert.equal(await positive.isChecked(), false);
      assert.equal(await negative.isChecked(), false);
      await tabTo(page, run);
      await page.keyboard.press('Enter');
      assert.match(await page.locator('#form-message').textContent(), /Choose Positive or Negative/);
      await assertFocus(positive, true);

      await tabTo(page, sentence);
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Backspace');
      assert.equal(await sentence.inputValue(), '');
      await tabTo(page, run);
      await page.keyboard.press('Enter');
      assert.match(await page.locator('#form-message').textContent(), /Write a sentence/);
      await assertFocus(sentence);

      await page.keyboard.insertText('word '.repeat(37).trim());
      await tabTo(page, run);
      await page.keyboard.press('Enter');
      assert.match(await page.locator('#form-message').textContent(), /up to 36 words/);
      await assertFocus(sentence);

      await page.keyboard.press('Control+a');
      await page.keyboard.insertText('This was wonderful.');
      await tabTo(page, positive);
      await page.keyboard.press('Space');
      await submit(page, /^Positive [<>]?\d+\.\d%$/);
      assert.equal(await score.textContent(), '0');
    }

    await tabTo(page, page.getByRole('link', { name: 'Example credits' }));
    await assertFocus(page.getByRole('link', { name: 'Example credits' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(url + 'notices/examples.txt');
    assert.match(await page.locator('body').textContent(), /CheckList/);
    assert.deepEqual(errors, []);
    assert.ok(requests.every(request => request.url.startsWith(url)
      && request.method === 'GET' && !request.hasBody));
    const weights = requests.filter(({ url }) => url.endsWith('/model_quantized.onnx'));
    assert.equal(weights.length, 1);
    return {
      name, width, height, comparisonBottom, initialContrast, draftContrast, resultContrast, selectedContrast,
      assetRefs,
      requests: requests.map(request => request.url.slice(url.length) || './'),
      modelRequests: weights.length,
      sentTextOrExternalRequests: 0,
    };
  } finally {
    await context.close();
  }
}

async function verifyRecovery(browser) {
  const context = await browser.newContext();
  try {
    const siteUrl = origin + alternatePrefix;
    const requests = [];
    context.on('request', request => requests.push(request.url()));
    await restrictNetwork(context, siteUrl);
    let weightRequests = 0;
    await context.route(siteUrl + '**/model_quantized.onnx', route => {
      weightRequests += 1;
      return weightRequests === 1 ? route.abort('failed') : route.continue();
    });
    const page = await context.newPage();
    await page.goto(siteUrl);
    await tabTo(page, page.getByRole('button', { name: 'Load an example' }));
    await page.keyboard.press('Enter');
    await tabTo(page, page.getByRole('radio', { name: 'Positive' }));
    await page.keyboard.press('ArrowRight');
    await submit(page, 'Test failed');
    assert.match(await page.locator('#form-message').textContent(), /Select Test it to retry/);
    assert.equal(await page.locator('#points').textContent(), '0');
    assert.equal(await page.locator('#words button').count(), 0);
    await submit(page, 'Positive 99.6%');
    assert.equal(await page.locator('#points').textContent(), '1');
    assert.equal(weightRequests, 2);
    assert.ok(requests.every(request => request.startsWith(siteUrl)));
    return { prefix: alternatePrefix, deliberatelyBlocked: 1, successfulRetry: true };
  } finally {
    await context.close();
  }
}

let browser;
try {
  await mkdir(screens, { recursive: true });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    headless: true,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  });
  const views = [];
  views.push(await verifyView(browser, { name: 'desktop', width: 1440, height: 900, mobile: false }));
  views.push(await verifyView(browser, { name: 'mobile', width: 390, height: 844, mobile: true }));
  const modelRecovery = await verifyRecovery(browser);
  console.log(JSON.stringify({ chromium: browser.version(), prefix, keyboardOnly: true, views, modelRecovery }, null, 2));
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolveClose => server.close(resolveClose));
}
