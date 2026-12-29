import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { buildSite } from '../scripts/site.mjs';
import { localServer } from '../scripts/server.mjs';
import { sample, workspace } from './fixtures.mjs';

const screenshots = process.env.SCREENSHOT_DIR;
const site = workspace();
const issues = [];
const checked = new Set();
let files = buildSite();
const server = localServer(() => files);
let browser;
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => issues.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') issues.push(msg.text()); });
  page.on('response', response => { if (response.status() >= 400) issues.push(response.url()); });
  // Inspect the exact clipboard payload without changing the developer's system clipboard.
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async value => { window.copied = value; };
  });

  async function visit(path) {
    const response = await page.goto(base + path, { timeout: 30000 });
    assert.equal(response.status(), 200);
    const width = await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(img => { img.loading = 'eager'; return img.decode(); }));
      return document.documentElement.scrollWidth;
    });
    assert.ok(width <= page.viewportSize().width, `${path} overflow: ${width} at ${page.viewportSize().width}`);
    const duplicates = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
      return ids.filter((id, i) => ids.indexOf(id) !== i);
    });
    assert.deepEqual(duplicates, []);
  }

  async function screenshot(name, fullPage = true) {
    if (screenshots) await page.screenshot({ path: join(screenshots, name + '-' + page.viewportSize().width + '.png'), fullPage });
  }

  async function crawl() {
    for (const [path] of files) {
      if (!path.endsWith('.html')) continue;
      await visit(path.replace(/index\.html$/, ''));
      const links = await page.evaluate(() => [...document.querySelectorAll('a[href],link[href],img[src],script[src]')]
        .map(el => el.href || el.src).filter(url => typeof url === 'string' && url.startsWith(location.origin + '/')));
      for (const url of links) {
        if (checked.has(url)) continue;
        const response = await page.request.get(url);
        assert.equal(response.status(), 200, `${path} → ${url}`);
        const hash = new URL(url).hash;
        if (hash) assert.ok((await response.text()).includes('id="' + decodeURIComponent(hash.slice(1)) + '"'), url);
        checked.add(url);
      }
    }
  }

  const widths = [1440, 1280, 768, 390, 320];
  const resize = width => page.setViewportSize({ width, height: width <= 390 ? 844 : 960 });
  for (const width of widths) {
    await resize(width);
    await visit('/');
    await screenshot('home');
    if (await page.locator('#research').count()) {
      assert.deepEqual(await page.locator('.site-nav a').allTextContents(), ['Products', 'Research', 'Team', 'Contact']);
      if (width <= 640) {
        await page.click('.nav-toggle');
        assert.equal(await page.getAttribute('.nav-toggle', 'aria-expanded'), 'true');
        assert.equal(await page.locator('.site-nav').evaluate(el => el.scrollWidth <= el.clientWidth), true);
        await screenshot('menu', false);
        await page.keyboard.press('Escape');
        assert.equal(await page.getAttribute('.nav-toggle', 'aria-expanded'), 'false');
        assert.ok(await page.locator('.nav-toggle:focus').count());
        await page.click('.nav-toggle');
      }
      await page.click('.site-nav [href="#research"]');
      await page.waitForURL('**/#research');
      if (width <= 640) assert.ok(await page.locator('#research:focus').count());
      await screenshot('latest', false);
      await page.click('.all-research');
      await page.waitForURL('**/research/');
    }
    await visit('/research/');
    await screenshot('list');
    for (const selector of ['.research-entry [target="_blank"]']) {
      assert.ok(await page.locator(selector).evaluateAll(links => links.every(a =>
        a.protocol === 'https:' && a.relList.contains('noopener') && a.relList.contains('noreferrer'))));
    }
    if (width <= 640) {
      await page.click('.nav-toggle');
      await page.click('.site-nav a[href="/research/"]');
      await page.waitForLoadState();
      await page.click('.nav-toggle');
      await page.click('.site-nav a[href="/#team"]');
      await page.waitForURL('**/#team');
    }
    console.log(width, 'home, list and navigation passed');
  }

  await resize(1440);
  await crawl();
  for (const path of ['/sitemap.xml', '/research/feed.xml']) {
    const xml = await (await page.request.get(base + path)).text();
    assert.equal(await page.evaluate(xml =>
      new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')?.textContent ?? null, xml), null);
  }

  const publicPaths = new Set(files.keys());
  files = buildSite({ preview: true });
  const draft = [...files.keys()].find(path =>
    /^\/research\/[a-z0-9-]+\/index\.html$/.test(path) && !publicPaths.has(path));
  if (draft) {
    for (const width of widths) {
      await resize(width);
      await visit(draft.replace(/index\.html$/, ''));
      assert.ok(await page.locator('.article-header .preview-label').isVisible());
      await screenshot('draft', false);
    }
  }

  sample(site.directory);
  files = buildSite(site);
  checked.clear();
  await resize(1280);
  await crawl();
  console.log('Local links and fragments passed.');
  await visit('/research/');
  await page.click('[data-filter="Reports"]');
  assert.equal(await page.locator('.research-entry:visible').count(), 2);
  await page.click('[data-filter="All"]');
  assert.equal(await page.locator('.research-entry:visible').count(), 6);

  for (const width of widths) {
    await resize(width);
    await visit('/research/writing-guide/');
    await screenshot('article', false);
    assert.equal(await page.locator('.diagram img').count(), 3);
    assert.equal(await page.locator('.katex').count(), 2);
    assert.ok(await page.locator('.table-wrap').evaluate(el => el.clientWidth < el.scrollWidth));
    assert.ok(await page.locator('.code-block pre').last().evaluate(el => el.clientWidth < el.scrollWidth));
    if (width <= 920) await page.click('.toc-inline summary');
    await page.click('.article-toc a[href="#example-2"]:visible');
    await page.waitForURL('**/#example-2');
    assert.ok(await page.locator('#example-2').evaluate(el => el.getBoundingClientRect().top >= document.querySelector('.site-header').offsetHeight));
    await page.locator('[data-copy="code"]').first().click();
    assert.equal(await page.evaluate(() => window.copied), 'fn main(x: Field) -> pub Field { x }\n');
    await page.click('.citation summary');
    for (const id of ['plain-text', 'bibtex']) {
      await page.click(`[data-copy="${id}"]`);
      assert.equal(await page.evaluate(() => window.copied), await page.textContent('#' + id));
    }
    await page.click('[data-copy="link"]');
    assert.equal(await page.evaluate(() => window.copied), 'https://masselabs.com/research/writing-guide/');
    await page.click('.article-nav [hreflang="ko"]');
    await page.waitForURL('**/writing-guide/ko/');
    await visit('/research/writing-guide/ko/');
    assert.equal(await page.getAttribute('html', 'lang'), 'ko');
    await screenshot('korean', false);
    await page.click('.article-nav [hreflang="en"]');
    await page.waitForURL('**/writing-guide/');
    console.log(width, 'English, Korean, diagrams, anchors, copy actions passed');
  }

  const noJS = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
  await noJS.goto(base + '/research/');
  assert.equal(await noJS.locator('.research-entry:visible').count(), 6);
  assert.equal(await noJS.locator('.research-filters:visible').count(), 0);
  await noJS.goto(base + '/research/writing-guide/');
  assert.ok(await noJS.locator('.article-body h2:visible').count());
  assert.equal(await noJS.locator('.diagram img').count(), 3);
  assert.deepEqual(issues, []);
  console.log('Static HTML without JS, RSS, sitemap and console passed.');
} finally {
  await browser?.close();
  server.close();
  site.clean();
}
