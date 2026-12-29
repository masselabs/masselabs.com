import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

export const origin = 'https://masselabs.com';
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const types = new Map([
  ['technical-report', { label: 'Technical Report', group: 'Reports', action: 'Read report' }],
  ['engineering-note', { label: 'Engineering Note', group: 'Engineering', action: 'Read note' }],
  ['benchmark', { label: 'Benchmark', group: 'Engineering', action: 'Read benchmark' }],
  ['research-paper', { label: 'Research Paper', group: 'Publications', action: 'Read paper' }],
  ['guest-article', { label: 'Guest Article', group: 'Publications', external: true }],
  ['partner-article', { label: 'Partner Article', group: 'Publications', external: true }],
]);

export function todayInKorea() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
}

export function requireField(ok, message) {
  if (!ok) throw new Error(message);
}

const text = value => typeof value === 'string' && value.trim().length > 0;
const validDate = value => text(value) && /^\d{4}-\d\d-\d\d$/.test(value) &&
  !isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

export function https(value) {
  if (!text(value) || !/^https:\/\/[^/]/i.test(value) || /[\s\\<>"\x00-\x1f]/.test(value)) return false;
  const url = URL.parse(value);
  return url && url.hostname && !url.username && !url.password;
}

function parseFile(file) {
  const source = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
  const parts = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(source);
  requireField(parts, 'Expected YAML frontmatter between --- lines');
  const data = parse(parts[1], { maxAliasCount: 0, stringKeys: true });
  requireField(data && typeof data === 'object' && !Array.isArray(data), 'Expected a YAML mapping');
  return { data, body: source.slice(parts[0].length).trim() };
}

function validate(post) {
  const { status, authors, date, updated, tags, body, externalUrl, repository, commit, doi } = post;
  const published = status === 'published';
  requireField(published || status === 'draft', 'status must be draft or published');
  for (const key of ['title', 'description', 'publisher', 'slug', 'language', 'type']) {
    requireField(text(post[key]), 'Missing or invalid ' + key);
  }
  requireField(slugPattern.test(post.slug), 'Invalid slug (use lowercase letters, digits and hyphens)');
  requireField(post.kind, 'Unsupported type: ' + post.type);
  requireField(Array.isArray(authors) && authors.length && authors.every(a => text(a?.name)), 'Expected authors with name');
  requireField(Array.isArray(tags) && tags.every(text), 'tags must be a list of strings');
  requireField(typeof post.featured === 'boolean', 'featured must be true or false');
  if (published || date != null) requireField(validDate(date), 'date must be YYYY-MM-DD');
  if (updated != null) requireField(validDate(updated) && (!date || updated >= date), 'updated must be YYYY-MM-DD on or after date');
  if (repository != null) requireField(https(repository), 'repository must be an HTTPS URL');
  if (commit != null) {
    requireField(repository && text(commit) && /^[a-f0-9]{7,40}$/i.test(commit), 'commit needs a repository and a 7–40 digit Git hash');
  }
  if (doi != null) requireField(text(doi) && /^10\.\d{4,9}\/\S+$/.test(doi), 'Invalid doi');
  for (const name of ['pdf', 'cover', 'ogImage']) {
    const value = post[name];
    if (value != null) requireField(https(value) || (text(value) && /^(?:\.\/)?assets\//.test(value)), name + ' needs an HTTPS or assets/ URL');
  }
  if (post.kind.external) {
    requireField(!body, 'External publications must have an empty body');
    if (published || externalUrl != null) requireField(https(externalUrl), 'externalUrl must be a valid HTTPS URL without credentials');
  } else {
    requireField(externalUrl == null, 'Use guest-article or partner-article for externalUrl');
    if (published) requireField(body, 'Missing article body');
  }
  if (published) {
    requireField(![post.title, post.description, post.publisher, ...authors.map(a => a.name)].some(s => s.startsWith('TODO:')) &&
      !/^_TODO_$/m.test(body), 'Remove template TODO placeholders before publishing');
  }
}

export function readPosts(directory, today = todayInKorea()) {
  const posts = [];
  // Git omits the directory when the last publication is removed.
  if (!existsSync(directory)) return posts;
  const seen = new Map();
  for (const folder of readdirSync(directory, { withFileTypes: true })) {
    if (!folder.isDirectory() || folder.name.startsWith('.')) continue;
    const path = join(directory, folder.name);
    let original;
    for (const filename of ['index.md', 'index.ko.md']) {
      const file = join(path, filename);
      const korean = filename === 'index.ko.md';
      if (korean && !existsSync(file)) continue;
      try {
        const { data, body } = parseFile(file);
        if (korean) {
          requireField(!original.kind.external, 'External publications cannot have translations');
          requireField(text(data.title) && text(data.description), 'Translation needs its own title and description');
          for (const key of ['slug', 'type', 'date', 'publisher']) {
            if (data[key] == null) data[key] = original[key];
            requireField(data[key] === original[key], 'Translation must share ' + key);
          }
        }
        const post = { tags: [], featured: false, ...original, ...data, file, body };
        if (korean) {
          // A new translation must opt in to publication independently.
          post.status = data.status ?? 'draft';
          post.language = data.language ?? 'ko';
          post.updated = data.updated ?? null;
        }
        requireField(post.language === (korean ? 'ko' : 'en'), 'Invalid language for ' + filename);
        post.kind = types.get(post.type);
        validate(post);
        const key = post.slug + '/' + post.language;
        requireField(!seen.has(key), 'Duplicate slug/language ' + key + ' (also ' + seen.get(key) + ')');
        seen.set(key, file);
        post.url = post.kind.external ? post.externalUrl : '/research/' + post.slug + (korean ? '/ko/' : '/');
        post.public = post.status === 'published' && post.date <= today && (!korean || original.public);
        if (!korean) original = post;
        posts.push(post);
      } catch (error) {
        throw new Error(file + ': ' + error.message, { cause: error });
      }
    }
  }
  return posts.sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999') || a.slug.localeCompare(b.slug));
}
