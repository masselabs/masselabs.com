import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { slugPattern } from './content.mjs';

const [, , slug, ...flags] = process.argv;
if (!slug || !slugPattern.test(slug) || flags.some(flag => flag !== '--external')) {
  console.error('Usage: npm run research:new -- lower-case-slug [--external]');
  process.exit(1);
}

const external = flags.includes('--external');
const dir = join('content/research', slug);
const template = external ? 'external-publication.md' : 'research-article.md';
const markdown = readFileSync(join('content/templates', template), 'utf8').replace('{{slug}}', slug);
try {
  mkdirSync('content/research', { recursive: true });
  mkdirSync(dir); // Exclusive even when another authoring process races us.
  writeFileSync(join(dir, '.gitignore'), '*\n', { flag: 'wx' });
  if (!external) mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.md'), markdown, { flag: 'wx' });
  console.log('Draft created in ' + dir + '/index.md');
  console.log('Remove ' + dir + '/.gitignore only when ready to share the source publicly.');
} catch (error) {
  console.error(error.code === 'EEXIST' ? dir + ' already exists. No files overwritten.' : error.message);
  process.exitCode = 1;
}
