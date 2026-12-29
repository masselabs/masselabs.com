import { origin } from '../scripts/content.mjs';
import { escape as e } from '../scripts/markdown.mjs';
import { authors, dateLabel, entries, previewLabel } from './research-list.mjs';

function related(post, posts) {
  const tags = new Set(post.tags.map(t => t.toLowerCase()));
  return posts.filter(item => item.slug !== post.slug && item.public)
    .map(item => ({ item, score: item.tags.filter(t => tags.has(t.toLowerCase())).length }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3).map(({ item }) => item);
}

function bibText(value) {
  return value.replace(/[\\{}%&#_$^~]/g, char => ({
    '\\': '\\textbackslash{}', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}',
  })[char] || '\\' + char);
}

function bibAuthor({ name }) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1 || name.includes(',')) return name;
  const family = parts.pop();
  return family + ', ' + parts.join(' ');
}

function citation(post, ko) {
  if (!post.date) return '';
  const year = post.date.slice(0, 4);
  const url = origin + post.url;
  const report = post.type === 'technical-report';
  const key = 'masselabs' + year + post.slug.replaceAll('-', '') + (ko ? 'ko' : '');
  const plain = `${authors(post)} (${year}). ${post.title}. ${post.publisher}. ${url}${post.doi ? ' DOI: ' + post.doi : ''}`;
  const fields = {
    author: post.authors.map(bibAuthor).join(' and '),
    title: post.title,
    [report ? 'institution' : 'howpublished']: post.publisher,
    year, url,
    ...(post.doi ? { doi: post.doi } : {}),
  };
  const bib = `@${report ? 'techreport' : 'misc'}{${key},\n` +
    Object.entries(fields).map(([name, value]) => `  ${name} = {${bibText(value)}}`).join(',\n') + '\n}';
  const block = (id, title, value) => `<div class="citation-format">
    <div class="code-bar"><strong>${title}</strong><button type="button" data-copy="${id}" hidden>${ko ? '인용 복사' : 'Copy citation'}</button></div>
    <pre id="${id}">${e(value)}</pre>
  </div>`;
  return `<details class="citation" id="citation"><summary>${ko ? '인용하기' : 'Cite this work'}</summary>
    ${block('plain-text', ko ? '일반 텍스트' : 'Plain text', plain)}
    ${block('bibtex', 'BibTeX', bib)}
  </details>`;
}

function contents(headings, ko) {
  if (headings.length < 3) return '';
  const title = ko ? '목차' : 'On this page';
  const list = `<ol>${headings.map(({ title, id, tag }) =>
    `<li class="toc-${tag}"><a href="#${id}">${e(title)}</a></li>`).join('')}</ol>`;
  return `<nav class="article-toc" aria-label="${title}">
    <div class="toc-side"><p class="chapter-label">${title}</p>${list}</div>
    <details class="toc-inline"><summary>${title}</summary>${list}</details>
  </nav>`;
}

function source(post, ko) {
  if (!post.repository) return '';
  const { repository, commit } = post;
  const commitUrl = repository.replace(/\/$/, '') + '/commit/' + commit;
  return `<section id="source-code" class="article-source">
    <h2>${ko ? '소스 코드' : 'Source code'}</h2>
    <a href="${e(repository)}">${e(repository)}</a>
    ${commit ? `<p>Commit <a href="${e(commitUrl)}"><code>${commit}</code></a></p>` : ''}
  </section>`;
}

export function articlePage(post, posts, alternate) {
  const ko = post.language === 'ko';
  const back = `<a class="text-link" href="/research/">← ${ko ? '연구 목록으로' : 'Back to research'}</a>`;
  const matches = related(post, posts);
  const repoLabel = post.repository && new URL(post.repository).hostname === 'github.com' ? 'GitHub' : 'Repository';
  return `<div class="company-section company-container research-article">
    <article>
      <header class="article-header">
        <div class="article-nav">${back}
          ${alternate ? `<a class="text-link" href="${alternate.url}" hreflang="${alternate.language}" lang="${alternate.language}">${ko ? 'English' : '한국어'}${alternate.public ? '' : ' (preview)'}</a>` : ''}
        </div>
        ${previewLabel(post)}
        <p class="chapter-label">${post.kind.label} · ${e(post.publisher)}</p>
        <h1>${e(post.title)}</h1>
        <p class="article-summary">${e(post.description)}</p>
        <p class="article-authors">${e(authors(post))}</p>
        <p class="article-dates">
          ${post.date ? `<span>${dateLabel(post.date, post.language)}</span>` : ''}
          ${post.updated ? `<span>${ko ? '최종 수정' : 'Last updated'} ${dateLabel(post.updated, post.language)}</span>` : ''}
          <span>${ko ? `읽는 시간 ${post.minutes}분` : `${post.minutes} min read`}</span>
        </p>
        <div class="article-actions">
          ${post.repository ? `<a class="text-link" href="${e(post.repository)}">${repoLabel} ↗</a>` : ''}
          ${post.pdf ? `<a class="text-link" download href="${e(post.pdf)}">${ko ? 'PDF 다운로드' : 'Download PDF'}</a>` : ''}
          ${post.doi ? `<a class="text-link" href="https://doi.org/${e(post.doi)}">DOI ${e(post.doi)} ↗</a>` : ''}
          <button class="text-link" type="button" data-copy="link" hidden>${ko ? '글 링크 복사' : 'Copy article link'}</button>
        </div>
        ${citation(post, ko)}
        ${post.cover ? `<img class="article-cover" src="${e(post.cover)}" alt="" />` : ''}
      </header>
      <div class="article-layout">
        ${contents(post.headings, ko)}
        <div class="article-body">${post.html}${source(post, ko)}</div>
      </div>
    </article>
    ${matches.length ? `<section class="related" id="related"><h2>${ko ? '관련 연구' : 'Related research'}</h2>${entries(matches)}</section>` : ''}
    ${back}
  </div>`;
}
