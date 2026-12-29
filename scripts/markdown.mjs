import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import { katex } from '@mdit/plugin-katex';
import Prism from 'prismjs';
import loadLanguages from 'prismjs/components/index.js';
import mermaid from '@mermaid-js/mermaid-base';
import flowchart from '@mermaid-js/diagram-flowchart';
import sequence from '@mermaid-js/diagram-sequence';
import architecture from '@mermaid-js/diagram-architecture';
import { https, requireField } from './content.mjs';

const languages = ['javascript', 'typescript', 'rust', 'solidity', 'python', 'bash', 'json', 'yaml', 'toml'];
loadLanguages(languages);
const aliases = new Map(Object.entries({
  js: 'javascript', ts: 'typescript', py: 'python', sh: 'bash', shell: 'bash',
  sol: 'solidity', yml: 'yaml', rs: 'rust', noir: 'rust', nr: 'rust',
}));

await mermaid.registerPlugins([flowchart, sequence, architecture]);
await mermaid.preload({ themes: ['base'], layouts: ['compass'] });
const diagramConfig = {
  deterministic: true, securityLevel: 'strict', theme: 'base',
  themeVariables: {
    primaryColor: '#f0f5f2', primaryTextColor: '#102133', primaryBorderColor: '#245d86',
    secondaryColor: '#fff8e8', lineColor: '#18344e', fontFamily: 'Inter, Arial, sans-serif',
  },
};

const md = new MarkdownIt({ html: false }).use(footnote).use(katex, {
  trust: false, maxSize: 20, throwOnError: true,
});
export const escape = md.utils.escapeHtml;

// Never copy an entire article directory. A draft translation may use private files there.
function asset(post, files, src, pdf = false) {
  if (https(src)) return src;
  const name = decodeURIComponent(src).replace(/^\.\//, '');
  const parts = name.split('/');
  requireField(parts[0] === 'assets' && parts.slice(1).every(p => /^[\p{L}\p{N}_-][\p{L}\p{N} ._-]*$/u.test(p)),
    `Use assets/ paths or HTTPS for images and downloads: ${src}`);
  requireField(pdf ? /\.pdf$/i.test(name) : /\.(png|jpe?g|webp|gif|avif)$/i.test(name), `Unsupported asset: ${src}`);
  const source = dirname(post.file);
  const real = realpathSync(join(source, name));
  requireField(real.startsWith(join(realpathSync(source), 'assets') + sep), 'Asset outside article directory');
  const path = `/research/${post.slug}/${name}`;
  files.set(path, readFileSync(real));
  return path.split('/').map(encodeURIComponent).join('/');
}

function diagram(token) {
  const { svg, width, height, diagramType } = mermaid.renderSync(token.content, { format: 'svg', config: diagramConfig });
  // An image document isolates Mermaid from the article DOM, IDs and scripts.
  const url = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  const alt = token.info.trim().replace(/^mermaid\s*/i, '') || diagramType + ' diagram';
  return `<figure class="diagram" tabindex="0"><img loading="lazy" width="${Math.ceil(width)}" height="${Math.ceil(height)}" src="${url}" alt="${escape(alt)}"></figure>\n`;
}

const rules = md.renderer.rules;
rules.fence = rules.code_block = (tokens, index, options, env) => {
  const token = tokens[index];
  const name = token.info.trim().split(/\s+/)[0].toLowerCase();
  if (name === 'mermaid') return diagram(token);
  const lang = aliases.get(name) || name;
  const known = languages.includes(lang);
  const code = known ? Prism.highlight(token.content, Prism.languages[lang], lang) : escape(token.content);
  return `<div class="code-block">
    <div class="code-bar"><span>${escape(name)}</span><button type="button" data-copy="code" hidden>${env.ko ? '코드 복사' : 'Copy code'}</button></div>
    <pre tabindex="0"><code${known ? ` class="language-${lang}"` : ''}>${code}</code></pre>
  </div>\n`;
};

rules.table_open = () => '<div class="table-wrap" tabindex="0"><table>\n';
rules.table_close = () => '</table></div>\n';
rules.figure_close = (tokens, i) => {
  const title = tokens[i].meta;
  return (title ? `<figcaption>${escape(title)}</figcaption>` : '') + '</figure>\n';
};
rules.heading_close = (tokens, i, opts, env, self) => {
  const heading = tokens[i].meta;
  const label = env.ko ? '문단 링크' : 'Link to section';
  return (heading ? ` <a class="permalink" href="#${heading.id}" aria-label="${label} · ${escape(heading.title)}">#</a>` : '') +
    self.renderToken(tokens, i, opts);
};

function decorate(tokens, post, files) {
  const headings = [];
  const used = new Set(['main', 'top', 'company-navigation', 'citation', 'bibtex', 'plain-text', 'related', 'source-code']);
  for (const [i, token] of tokens.entries()) {
    if (token.type === 'heading_open') {
      if (token.tag === 'h1') token.tag = tokens[i + 2].tag = 'h2';
      const title = tokens[i + 1].children.map(t => t.content).join('').trim();
      const base = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'section';
      let id = base;
      for (let n = 2; used.has(id) || /^fn(ref)?\d+$/.test(id); n++) id = base + '-' + n;
      used.add(id);
      token.attrSet('id', id);
      const heading = { title, id, tag: token.tag };
      tokens[i + 2].meta = heading;
      if (['h2', 'h3'].includes(token.tag)) headings.push(heading);
    }
    if (token.type !== 'inline') continue;
    for (const item of token.children) {
      if (item.type === 'image') {
        item.attrSet('src', asset(post, files, item.attrGet('src')));
        item.attrSet('loading', 'lazy');
        if (token.children.length === 1 && tokens[i - 1]?.type === 'paragraph_open' && !tokens[i - 1].hidden) {
          tokens[i - 1].tag = 'figure';
          tokens[i + 1].type = 'figure_close';
          tokens[i + 1].meta = item.attrGet('title');
        }
      }
      if (item.type === 'link_open') {
        const href = item.attrGet('href');
        if (/^(?:\.\/)?assets\//.test(href)) {
          item.attrSet('href', asset(post, files, href, /\.pdf$/i.test(href)));
        }
        post.links.push(item.attrGet('href'));
      }
    }
  }
  return headings;
}

md.core.ruler.push('article', ({ tokens, env }) => {
  env.post.headings = decorate(tokens, env.post, env.files);
});

export function renderArticle(post, files) {
  try {
    for (const key of ['cover', 'ogImage', 'pdf']) {
      if (post[key]) post[key] = asset(post, files, post[key], key === 'pdf');
    }
    const env = { post, files, ko: post.language === 'ko' };
    post.links = [];
    post.html = md.render(post.body, env);
    post.math = post.html.includes('class="katex"');
    const words = post.body.match(/[\p{L}\p{N}]+/gu)?.length || 0;
    post.minutes = Math.max(1, Math.ceil(words / (env.ko ? 150 : 220)));
  } catch (error) {
    throw new Error(post.file + ': ' + error.message, { cause: error });
  }
}
