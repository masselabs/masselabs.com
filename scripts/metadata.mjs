import { origin } from './content.mjs';
import { escape as e } from './markdown.mjs';
import { authors, introduction } from '../templates/research-list.mjs';

const absolute = path => new URL(path, origin).href;
const feedUrl = origin + '/research/feed.xml';
const indexUrl = origin + '/research/';
const organization = { '@type': 'Organization', name: 'Masse Labs', url: origin + '/' };

export const feedLink = `<link rel="alternate" type="application/rss+xml" title="Masse Labs Research" href="/research/feed.xml" />`;

export function metadata(posts, post, alternate) {
  const title = post ? post.title + ' — Masse Labs Research' : 'Research — Masse Labs';
  const description = post?.description || introduction;
  const url = post ? absolute(post.url) : indexUrl;
  const image = absolute(post?.ogImage || post?.cover || '/assets/brand/masse-labs-cover.png');
  const lang = post?.language || 'en';
  const schema = {
    '@context': 'https://schema.org', url, description, image, inLanguage: lang,
    ...(post ? {
      '@type': 'TechArticle', headline: post.title,
      author: post.authors.map(({ name }) => ({ '@type': 'Person', name })),
      publisher: { '@type': 'Organization', name: post.publisher },
      datePublished: post.date, dateModified: post.updated || undefined,
      identifier: post.doi || undefined, keywords: post.tags.length ? post.tags : undefined,
    } : {
      '@type': 'CollectionPage', name: title, publisher: organization,
      mainEntity: { '@type': 'ItemList', itemListElement: posts.filter(p => p.public).map((p, i) => ({
        '@type': 'ListItem', position: i + 1, name: p.title, url: absolute(p.url),
      })) },
    }),
  };
  const alternates = post?.public && alternate?.public ? [post, alternate] : [];
  const articleMeta = post ? [
    ...post.authors.map(a => `<meta name="author" content="${e(a.name)}" />`),
    post.date && `<meta property="article:published_time" content="${post.date}" />`,
    post.updated && `<meta property="article:modified_time" content="${post.updated}" />`,
  ] : [];
  return `<title>${e(title)}</title>
  <meta name="description" content="${e(description)}" />
  <link rel="canonical" href="${e(url)}" />
  ${alternates.map(p => `<link rel="alternate" hreflang="${p.language}" href="${absolute(p.url)}" />`).join('\n  ')}
  <meta property="og:site_name" content="Masse Labs" />
  <meta property="og:type" content="${post ? 'article' : 'website'}" />
  <meta property="og:locale" content="${lang === 'ko' ? 'ko_KR' : 'en_US'}" />
  <meta property="og:title" content="${e(title)}" />
  <meta property="og:description" content="${e(description)}" />
  <meta property="og:url" content="${e(url)}" />
  <meta property="og:image" content="${e(image)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${e(title)}" />
  <meta name="twitter:description" content="${e(description)}" />
  <meta name="twitter:image" content="${e(image)}" />
  ${articleMeta.filter(Boolean).join('\n  ')}
  ${post?.math ? '<link rel="stylesheet" href="/research/katex/katex.min.css" />' : ''}
  <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>`;
}

export function sitemap(pages, posts) {
  const urls = [...pages.map(path => ({ url: path })), ...posts];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(p => `  <url><loc>${e(absolute(p.url))}</loc>${p.date ? `<lastmod>${p.updated || p.date}</lastmod>` : ''}</url>`).join('\n')}
</urlset>\n`;
}

export function feed(posts) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
  <title>Masse Labs Research</title>
  <link>${indexUrl}</link>
  <atom:link href="${feedUrl}" rel="self" type="application/rss+xml"/>
  <description>${e(introduction)}</description>
  <language>en</language>
${posts.map(p => `  <item>
    <title>${e(p.title)}</title>
    <link>${e(absolute(p.url))}</link>
    <guid isPermaLink="true">${e(absolute(p.url))}</guid>
    <description>${e(p.description)}</description>
    <pubDate>${new Date(p.date).toUTCString().replace('GMT', '+0900')}</pubDate>
    <dc:creator>${e(authors(p))}</dc:creator>
    <dc:publisher>${e(p.publisher)}</dc:publisher>
    <category>${p.kind.label}</category>
  </item>`).join('\n')}
</channel>
</rss>\n`;
}
