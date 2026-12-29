import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildSite } from './site.mjs';

function writeSite(files) {
  const staging = mkdtempSync('.research-');
  try {
    for (const [url, content] of files) {
      const path = join(staging, url);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }
    rmSync('dist', { recursive: true, force: true });
    renameSync(staging, 'dist');
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

try {
  const files = buildSite();
  if (process.argv.includes('--check')) {
    buildSite({ preview: true });
    console.log('Checked public site, drafts and translations. No files written.');
  } else {
    writeSite(files);
    console.log(`Built ${files.size} public files in dist/`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
