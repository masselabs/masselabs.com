import { createServer } from 'node:http';
import { extname } from 'node:path';

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.pdf': 'application/pdf',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.zip': 'application/zip',
};

export function localServer(getFiles, clients) {
  return createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host)) return res.writeHead(403).end();
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    } catch {
      return res.writeHead(400).end();
    }
    if (clients && path === '/__reload') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(': ready\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    const files = getFiles();
    if (files.has(path + '/index.html')) return res.writeHead(301, { Location: encodeURI(path + '/') }).end();
    if (path.endsWith('/')) path += 'index.html';
    let content = files.get(path);
    if (content == null) return res.writeHead(404).end('Not found');
    const ext = extname(path).toLowerCase();
    if (clients && ext === '.html') {
      content = content.toString().replace('</body>', `<script>
        const changes = new EventSource('/__reload');
        changes.onmessage = () => location.reload();
      </script></body>`);
    }
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    res.end(content);
  });
}
