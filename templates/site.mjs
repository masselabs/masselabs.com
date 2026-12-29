import { feedLink, metadata } from '../scripts/metadata.mjs';
import { filters, homeSection, indexPage } from './research-list.mjs';
import { articlePage } from './research-article.mjs';

function fragment(html, pattern) {
  const match = html.match(pattern);
  if (!match) throw new Error('index.html: missing shared markup ' + pattern);
  return match[0];
}

// The existing home page remains the single source of the header, footer and font links.
export function renderPages(home, items, files) {
  const posts = items.filter(item => item.language === 'en');
  const active = posts.length > 0;
  const extra = `<link rel="stylesheet" href="/research.css?v=20261229" />\n  ${feedLink}`;
  for (const slot of ['nav', 'section', 'head']) fragment(home, new RegExp('<!-- research-' + slot + ' -->'));
  const shared = home
    .replace('<!-- research-nav -->', active ? '<a href="#research">Research</a>' : '')
    .replace('<!-- research-head -->', active ? extra : '');
  files.set('/index.html', shared.replace('<!-- research-section -->', () => homeSection(posts)));

  const resources = fragment(shared, /<link rel="icon"[\s\S]*?href="style\.css[^>]*>/)
    .replace('href="style.css', 'href="/style.css');
  const header = fragment(shared, /<a class="skip-link"[\s\S]*?<\/header>/)
    .replace('href="#top"', 'href="/"').replace('src="masselabs-logo.svg"', 'src="/masselabs-logo.svg"')
    .replace('href="#research"', 'href="/research/" aria-current="location"')
    .replace(/href="#(products|team|contact)"/g, 'href="/#$1"');
  const footer = fragment(shared, /<footer class="site-footer">[\s\S]*?<\/script>/)
    .replace(/(href|src)="(?!https?:|\/)/g, '$1="/');
  const controls = filters(posts);

  function layout(main, post, alternate) {
    return `<!DOCTYPE html>
<html lang="${post?.language || 'en'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${metadata(posts, post, alternate)}
  ${resources}
  ${extra}
</head>
<body class="company-home research-page" id="top">
  ${header}
  <main id="main">${main}</main>
  ${footer}
  ${post || controls ? '<script src="/research.js?v=20261229" defer></script>' : ''}
</body>
</html>\n`;
  }

  files.set('/research/index.html', layout(indexPage(posts, controls)));
  for (const post of items) {
    if (post.kind.external) continue;
    const alternate = items.find(item => item.slug === post.slug && item.language !== post.language);
    files.set(post.url + 'index.html', layout(articlePage(post, posts, alternate), post, alternate));
  }
}
