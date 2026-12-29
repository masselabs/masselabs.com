import { mkdirSync, watch } from 'node:fs';
import { parseArgs } from 'node:util';
import { buildSite } from './site.mjs';
import { localServer } from './server.mjs';

const { values } = parseArgs({ options: {
  drafts: { type: 'boolean', default: false },
  port: { type: 'string', default: process.env.PORT || '4173' },
} });
const clients = new Set();
const render = () => buildSite({ preview: values.drafts, checkLinks: false });
let files = render();
let change;

function refresh() {
  clearTimeout(change);
  change = setTimeout(() => {
    try {
      files = render();
      for (const client of clients) client.write('data: reload\n\n');
      console.log('Rebuilt preview.');
    } catch (error) {
      console.error('Showing last good preview.', error.message);
    }
  }, 120);
}

mkdirSync('content/research', { recursive: true });
watch('content/research', { recursive: true }, refresh);
watch('assets', { recursive: true }, refresh);
watch('.', (_, name) => { if (/\.(html|css|js)$/.test(name)) refresh(); });
localServer(() => files, clients).listen(Number(values.port), '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${values.port}/research/ · ${values.drafts ? 'Includes unpublished drafts' : 'Public content only'}`);
});
