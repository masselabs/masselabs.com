import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readPosts, origin } from './content.mjs';
import { renderArticle } from './markdown.mjs';
import { feed, sitemap } from './metadata.mjs';
import { renderPages } from '../templates/site.mjs';

const legacy = ['privacy.html', 'terms.html', 'support.html', 'brand.html'];
const staticFiles = [
  ...legacy, 'CNAME', 'style.css', 'script.js', 'brand.css', 'research.css', 'research.js',
  'favicon.svg', 'masselabs-logo.png', 'masselabs-logo.svg', 'dojang-scan-logo.svg',
  'team-jh-hyun.jpg', 'team-sy-hyun.jpg', 'openstoa-logo.png', 'zkproofport-logo.jpg',
];

function copyAssets(files, dir, pattern, target = dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && pattern.test(entry.name)) {
      files.set('/' + target + '/' + entry.name, readFileSync(join(dir, entry.name)));
    }
  }
}

// Check the actual output map, so a link to a hidden draft fails in the public build.
function checkArticleLinks(items, files) {
  for (const post of items) {
    if (post.kind.external) continue;
    for (const href of post.links) {
      const url = URL.parse(href, origin + post.url);
      if (!url || url.origin !== origin) continue;
      try {
        let path = decodeURIComponent(url.pathname);
        if (path.endsWith('/')) path += 'index.html';
        else if (files.has(path + '/index.html')) path += '/index.html';
        if (!files.has(path)) throw new Error('missing page or file');
        if (url.hash && path.endsWith('.html')) {
          const id = decodeURIComponent(url.hash.slice(1));
          if (!files.get(path).toString().includes(`id="${id}"`)) throw new Error('missing anchor');
        }
      } catch (error) {
        throw new Error(`${post.file}: ${error.message} in link ${href}`);
      }
    }
  }
}

// Only this allowlist and the output of the renderers can reach the server or dist/.
export function buildSite({ directory = 'content/research', preview = false, today, checkLinks = true } = {}) {
  const files = new Map();
  for (const path of staticFiles) files.set('/' + path, readFileSync(path));
  copyAssets(files, 'assets/brand', /^(?:masse-labs-[\w-]+\.(?:png|svg|zip)|kproof-symbol\.svg|INTER-OFL\.txt|brand-guidelines\.txt)$/);
  copyAssets(files, 'assets/recognition', /^[\w-]+\.(?:svg|png|webp)$/);

  const items = readPosts(directory, today).filter(post => post.public || preview);
  for (const post of items) {
    if (!post.kind.external) renderArticle(post, files);
  }
  if (items.some(post => post.math)) {
    const katex = 'node_modules/katex/';
    files.set('/research/katex/katex.min.css', readFileSync(katex + 'dist/katex.min.css'));
    files.set('/research/katex/LICENSE', readFileSync(katex + 'LICENSE'));
    copyAssets(files, katex + 'dist/fonts', /\.(woff2?|ttf)$/, 'research/katex/fonts');
  }

  renderPages(readFileSync('index.html', 'utf8'), items, files);
  const published = items.filter(post => post.public);
  const pages = ['/', ...legacy.map(name => '/' + name), '/research/'];
  files.set('/sitemap.xml', sitemap(pages, published.filter(post => !post.kind.external)));
  files.set('/research/feed.xml', feed(published.filter(post => post.language === 'en')));
  files.set('/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
  if (checkLinks) checkArticleLinks(items, files);
  return files;
}
