import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { buildSite } from '../scripts/site.mjs';
import { add, workspace, sample } from './fixtures.mjs';

function setup(t) {
  const site = workspace();
  t.after(site.clean);
  return site;
}

const count = (html, value) => html.split(value).length - 1;
const list = files => files.get('/research/index.html');
const home = files => files.get('/index.html');
const entry = 'class="research-entry"';

test('zero to three homepage items, date ordering, one entry per slug, deletion-safe rebuild', t => {
  const site = setup(t);
  const { directory } = site;
  const empty = buildSite(site);
  assert.doesNotMatch(home(empty), /href="#research"|Latest research/);
  assert.doesNotMatch(list(empty), />Research<\/a>/);
  for (const [i, slug] of ['early', 'latest', 'middle', 'oldest'].entries()) {
    add(directory, slug, { date: ['2026-01-15', '2026-12-29', '2026-03-04', '2025-01-10'][i] });
    const files = buildSite(site);
    assert.equal(count(home(files), entry), Math.min(i + 1, 3));
    assert.equal(count(list(files), entry), i + 1);
  }
  const files = buildSite(site);
  assert.match(home(files), /latest\/[\s\S]*middle\/[\s\S]*early\//);
  assert.doesNotMatch(home(files), /oldest/);
  assert.doesNotMatch(list(files), /data-filter/);
  assert.match(list(files), /href="\/research\/oldest\/"/);
  assert.ok(files.has('/research/latest/index.html'));
  rmSync(join(directory, 'latest'), { recursive: true });
  const removed = buildSite(site);
  assert.ok(!removed.has('/research/latest/index.html'));
  assert.doesNotMatch(removed.get('/sitemap.xml'), /\/latest\//);
  assert.match(home(removed), /oldest\//);
});

test('draft and future content, translations and assets cannot leak through any public surface', t => {
  const site = setup(t);
  const { directory } = site;
  add(directory, 'visible', { tags: ['shared'] });
  const dir = add(directory, 'visible', { title: 'PRIVATE_TRANSLATION', status: 'draft' }, '![x](assets/private.png)', true);
  writeFileSync(join(dir, 'assets/private.png'), 'PRIVATE_ASSET');
  add(directory, 'hidden-draft', { date: null, status: 'draft', tags: ['shared'] }, 'PRIVATE_BODY');
  add(directory, 'hidden-future', { date: '2026-12-30', tags: ['shared'] });
  const files = buildSite(site);
  for (const [url, data] of files) {
    assert.doesNotMatch(url, /hidden-|private\.png|\.md$|\.mjs$|node_modules|package|\/content\//);
    if (typeof data === 'string') assert.doesNotMatch(data, /PRIVATE_|hidden-|hreflang|\/ko\/|Related research/);
  }
  const preview = buildSite({ ...site, preview: true });
  assert.match(list(preview), /Draft · Local preview/);
  assert.ok(preview.has('/research/visible/ko/index.html'));
  assert.ok(preview.has('/research/visible/assets/private.png'));
  for (const key of ['/sitemap.xml', '/research/feed.xml']) assert.equal(preview.get(key), files.get(key));
  assert.ok(buildSite({ ...site, today: '2026-12-30' }).has('/research/hidden-future/index.html'));
});

test('external publications retain publisher, author and URL without internal routes', t => {
  const site = setup(t);
  add(site.directory, 'external', { type: 'partner-article', publisher: 'Publisher',
    externalUrl: 'https://example.org/source?a=1&b=2' }, '');
  const files = buildSite(site);
  assert.match(home(files), /Read on Publisher ↗/);
  assert.match(list(files), /Partner Article[\s\S]*First Author, Second Author/);
  assert.match(list(files), /target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(files.get('/sitemap.xml'), /example\.org|external/);
  assert.match(files.get('/research/feed.xml'), /example.org\/source\?a=1&amp;b=2/);
  assert.ok(!files.has('/research/external/index.html'));
});

test('en/ko rendering, local assets, diagrams, math, footnotes, citations, discovery', t => {
  const site = setup(t);
  sample(site.directory);
  const files = buildSite(site);
  const en = files.get('/research/writing-guide/index.html');
  const ko = files.get('/research/writing-guide/ko/index.html');
  assert.equal(count(list(files), entry), 6);
  assert.equal(count(list(files), 'data-filter='), 4);
  assert.equal(count(en, entry), 3);
  assert.equal(count(en, 'data:image/svg+xml;base64,'), 3);
  assert.equal(count(en, 'hreflang="ko"'), 2);
  for (const fragment of ['<table>', '<blockquote>', 'class="footnotes"', 'id="example-2"', 'class="permalink"',
    'class="katex"', 'class="token keyword"', '<figcaption>Masse Labs</figcaption>', 'Last updated', '/commit/1ecc2b2',
    'Download PDF', '@techreport{masselabs2026writingguide', 'Author, First and Author, Second', '"@type":"TechArticle"']) {
    assert.ok(en.includes(fragment), fragment);
  }
  assert.ok(files.has('/research/writing-guide/assets/mark.png'));
  assert.ok(!files.has('/research/writing-guide/assets/notes.txt'));
  assert.match(ko, /<html lang="ko">/);
  assert.match(ko, /rel="canonical" href="https:\/\/masselabs\.com\/research\/writing-guide\/ko\/"/);
  assert.match(ko, /src="\/research\/writing-guide\/assets\/mark.png"/);
  assert.match(ko, /datetime="2026-12-26"/);
  assert.doesNotMatch(ko, /dateModified|최종 수정/);
  assert.match(files.get('/sitemap.xml'), /writing-guide\/ko\//);
  assert.equal(count(files.get('/research/feed.xml'), '<item>'), 6);
  assert.match(files.get('/research/note-0/index.html'), /@misc/);
  assert.doesNotMatch(files.get('/research/note-0/index.html'), /article-toc|Download PDF|katex|hreflang|Last updated/);
});

test('filter threshold ignores empty groups and a single group', t => {
  const site = setup(t);
  for (let i = 0; i < 6; i++) add(site.directory, 'note-' + i, {});
  assert.doesNotMatch(list(buildSite(site)), /data-filter=/);
  add(site.directory, 'other', { type: 'benchmark' });
  const html = list(buildSite(site));
  assert.equal(count(html, 'data-filter='), 3);
  assert.doesNotMatch(html, /data-filter="Publications"/);
});

test('invalid metadata and assets fail with the input file name', t => {
  const site = setup(t);
  const check = (data, body, message) => {
    add(site.directory, 'invalid', data, body);
    assert.throws(() => buildSite(site), error => error.message.includes('invalid/index.md') && message.test(error.message));
  };
  for (const field of ['title', 'description', 'slug', 'language', 'authors', 'type', 'publisher', 'status', 'date']) {
    check({ [field]: null }, 'Body', new RegExp(field));
  }
  check({ date: '2026-02-30' }, 'Body', /date/);
  check({ slug: 'Foo/../B' }, 'Body', /slug/);
  for (const externalUrl of ['http://bad.test', 'javascript:x', 'https://a@b.example', 'https://', null]) {
    check({ type: 'guest-article', externalUrl }, '', /externalUrl/);
  }
  check({}, '![x](assets/../secret.png)', /assets/);
  check({}, '![x](assets/missing.png)', /missing/);
  add(site.directory, 'invalid', {});
  add(site.directory, 'second', { slug: 'invalid' });
  assert.throws(() => buildSite(site), /index\.md: Duplicate slug\/language.*index\.md/);
});

test('links resolve against the right language, anchors and visible output', t => {
  const site = setup(t);
  add(site.directory, 'target', { status: 'draft' }, '## Section');
  add(site.directory, 'source', {}, '[Hidden](/research/target/#section)');
  assert.throws(() => buildSite(site), /source\/index.md: missing page or file/);
  assert.doesNotThrow(() => buildSite({ ...site, preview: true }));
  add(site.directory, 'target', {}, '## Renamed');
  assert.throws(() => buildSite(site), /source\/index.md: missing anchor/);
  add(site.directory, 'source', {}, '[Valid](/research/target/#renamed)');
  add(site.directory, 'source', {}, '## 개요\n\n[목차](#개요)', true);
  assert.doesNotThrow(() => buildSite(site));
});

test('metadata, HTML, diagrams and code cannot inject executable markup', t => {
  const site = setup(t);
  const payload = '</script><script>alert(1)</script>';
  add(site.directory, 'safety', { title: payload, authors: [{ name: payload }] },
    payload + '\n\n[x](javascript:alert(1))\n\n~~~unknown\n' + payload +
    '\n~~~\n\n~~~mermaid ' + payload + '\nflowchart LR\n A --> B\n~~~\n');
  const files = buildSite(site);
  for (const html of [home(files), list(files), files.get('/research/safety/index.html')]) {
    assert.doesNotMatch(html, /<script>alert|href="javascript:/);
    assert.match(html, /&lt;script&gt;/);
  }
  const code = ['noir', 'rust', 'solidity', 'typescript', 'javascript', 'python', 'bash', 'json', 'yaml', 'toml'];
  add(site.directory, 'languages', {}, code.map(lang => '~~~' + lang + '\n42\n~~~').join('\n\n'));
  assert.equal(count(buildSite(site).get('/research/languages/index.html'), 'class="language-'), code.length);
});

test('authoring command is exclusive, draft-only and supports external templates', t => {
  const site = setup(t);
  const cwd = site.directory;
  cpSync('content/templates', join(cwd, 'content/templates'), { recursive: true });
  const run = (...args) => spawnSync(process.execPath, [resolve('scripts/new-research.mjs'), ...args], { cwd });
  assert.equal(run('example').status, 0);
  assert.ok(existsSync(join(cwd, 'content/research/example/assets')));
  assert.equal(run('offsite', '--external').status, 0);
  assert.match(readFileSync(join(cwd, 'content/research/offsite/index.md'), 'utf8'), /externalUrl: null/);
  const directory = join(cwd, 'content/research');
  assert.equal(count(list(buildSite({ directory })), entry), 0);
  assert.equal(count(list(buildSite({ directory, preview: true })), entry), 2);
  const path = join(directory, 'example/index.md');
  writeFileSync(path, 'existing');
  assert.notEqual(run('example').status, 0);
  assert.equal(readFileSync(path, 'utf8'), 'existing');
  assert.notEqual(run('../escape').status, 0);
});

test('original site paths and domain are preserved byte for byte', () => {
  const files = buildSite();
  for (const name of ['privacy.html', 'terms.html', 'support.html', 'brand.html', 'CNAME']) {
    assert.deepEqual(files.get('/' + name), readFileSync(name));
  }
});
