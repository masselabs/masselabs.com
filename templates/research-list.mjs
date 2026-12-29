import { escape as e } from '../scripts/markdown.mjs';
import { types } from '../scripts/content.mjs';

export const introduction = 'Technical reports, engineering notes, and publications on zero-knowledge proofs, digital identity, and privacy-preserving infrastructure.';

export function dateLabel(date, language = 'en') {
  if (!date) return '';
  const formatted = new Date(date).toLocaleDateString(language, {
    timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric',
  });
  return `<time datetime="${date}">${formatted}</time>`;
}

export const authors = post => post.authors.map(a => a.name).join(', ');

export function previewLabel(post) {
  if (post.public) return '';
  const label = post.status === 'draft' ? 'Draft' : 'Unpublished';
  return `<strong class="preview-label">${label} · Local preview</strong>`;
}

function entry(post, compact) {
  const tag = compact ? 'h3' : 'h2';
  const external = post.kind.external;
  const href = e(post.url || '');
  const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
  const label = external ? `Read on ${e(post.publisher)} ↗` : post.kind.action + ' →';
  return `<article class="research-entry" data-group="${post.kind.group}">
    <div>
      ${previewLabel(post)}
      <p class="entry-meta"><span>${post.kind.label}</span> · ${e(post.publisher)}${post.date ? ' · ' + dateLabel(post.date) : ''}</p>
      <${tag}>${post.url ? `<a href="${href}"${attrs}>${e(post.title)}</a>` : e(post.title)}</${tag}>
      <p class="entry-summary">${e(post.description)}</p>
      ${compact ? '' : `<p class="entry-author">${e(authors(post))}</p>`}
    </div>
    ${post.url ? `<a class="text-link" href="${href}"${attrs} aria-label="${label} · ${e(post.title)}">${label}</a>` : ''}
  </article>`;
}

export function entries(posts, compact = true) {
  return `<div class="research-list">${posts.map(post => entry(post, compact)).join('\n')}</div>`;
}

export function homeSection(posts) {
  if (!posts.length) return '';
  return `<section class="company-section research-section" id="research" aria-labelledby="research-title">
    <div class="company-container">
      <div class="chapter-heading"><p class="chapter-label">Research</p><h2 id="research-title">Latest research.</h2></div>
      ${entries(posts.slice(0, 3))}
      <a class="text-link all-research" href="/research/">View all research →</a>
    </div>
  </section>`;
}

export function filters(posts) {
  const groups = new Set(Array.from(types.values(), type => type.group));
  const active = [...groups].filter(group => posts.some(post => post.kind.group === group));
  if (posts.length < 6 || active.length < 2) return '';
  return `<div class="research-filters" role="group" aria-label="Filter research" hidden>
    ${['All', ...active].map(group =>
      `<button type="button" aria-pressed="${group === 'All'}" data-filter="${group}">${group}</button>`).join('\n')}
  </div>`;
}

export function indexPage(posts, controls) {
  return `<section class="company-section company-container research-index" aria-labelledby="research-title">
    <div class="chapter-heading"><p class="chapter-label">Masse Labs</p><h1 id="research-title">Research</h1></div>
    <div class="index-intro"><p>${introduction}</p><a class="text-link" href="/research/feed.xml">RSS feed →</a></div>
    ${controls}
    ${posts.length ? entries(posts, false) : ''}
  </section>`;
}
