/* Renders frames of reel.html in headless Chromium.
 *
 *   node render.cjs still <outDir> <t1,t2,...>        render stills at given times (seconds)
 *   node render.cjs range <outDir> <fromFrame> <toFrame> [fps]   render frames [from, to)
 */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.statusCode = 404; return rsp.end(); }
      rsp.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream');
      fs.createReadStream(f).pipe(rsp);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

(async () => {
  const [mode, outDir, a, b, c] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const srv = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/reel.html`);
  await page.evaluate(() => window.ready);

  if (mode === 'still') {
    for (const t of a.split(',').map(Number)) {
      await page.evaluate(tt => window.seek(tt), t);
      await page.screenshot({ path: path.join(outDir, `t_${t.toFixed(2).padStart(5, '0')}.png`) });
    }
  } else if (mode === 'range') {
    const fps = Number(c || 30), from = Number(a), to = Number(b);
    for (let i = from; i < to; i++) {
      await page.evaluate(tt => window.seek(tt), i / fps);
      await page.screenshot({ path: path.join(outDir, `f_${String(i).padStart(4, '0')}.png`) });
    }
  }
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
