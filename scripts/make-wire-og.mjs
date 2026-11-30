// Draws the Wire link card (src/wire/og-wire.png, 1200x630) from the built home at 1200x630, tape hidden.
// Usage: node build.mjs && node scripts/make-wire-og.mjs   (needs Playwright; run build.mjs again to copy it to docs/og-wire.png)
import { chromium } from '/workspace/sites/agenttrustlayer/qa/gate1280/node_modules/playwright/index.mjs';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
const root = new URL('../docs/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = createServer((q, r) => { let f = join(root, decodeURIComponent(q.url.split('?')[0])); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0);
const port = srv.address().port;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await p.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
await p.addStyleTag({ content: '.tape-wrap{display:none!important}.w-main{padding-top:40px!important}' });
await p.screenshot({ path: new URL('../src/wire/og-wire.png', import.meta.url).pathname });
await b.close(); srv.close();
