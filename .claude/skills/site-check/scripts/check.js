#!/usr/bin/env node
// Usage: node check.js <output-dir>. Run from anywhere; checks the repository root.
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../../../..');
const out = process.argv[2];
if (!out) { console.error('Usage: node check.js <output-dir>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const pages = fs.readdirSync(root).filter(f => f.endsWith('.html') && !f.startsWith('google'));
if (fs.existsSync(path.join(root, 'de/index.html'))) pages.push('de/index.html');
const newsDir = path.join(root, 'novyny');
if (fs.existsSync(newsDir)) fs.readdirSync(newsDir).sort().reverse().slice(0, 2).forEach(d => pages.push(`novyny/${d}/index.html`));
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let file;
  try { file = path.join(root, decodeURIComponent(req.url.split('?')[0])); } catch { file = ''; }
  if (file.endsWith(path.sep)) file += 'index.html';
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); return res.end();
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const problems = new Set();
  const check = async ({ name, width }) => {
    const page = await browser.newPage({ viewport: { width, height: width < 700 ? 844 : 900 } });
    const add = m => problems.add(`${name}: ${m}`);
    await page.route(u => u.origin !== base, r => { add(`loads from another site: ${new URL(r.request().url()).host}`); r.abort(); });
    page.on('pageerror', e => add(`JS error: ${e.message}`));
    page.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400) add(`missing file ${decodeURIComponent(r.url().slice(base.length))}`); });
    await page.goto(`${base}/${name}`, { waitUntil: 'load' });
    await page.evaluate(async () => {
      document.documentElement.style.scrollBehavior = 'auto';
      for (let y = 0; y < document.documentElement.scrollHeight; y += 400) {
        scrollTo(0, y); await new Promise(r => setTimeout(r, 40));
      }
      scrollTo(0, 0);
    });
    await page.waitForTimeout(400);
    const found = await page.evaluate(() => {
      const f = [], ids = {};
      document.querySelectorAll('[id]').forEach(e => { ids[e.id] = (ids[e.id] || 0) + 1; });
      for (const [id, n] of Object.entries(ids)) if (n > 1) f.push(`duplicate id "${id}" x${n}`);
      const h1 = document.querySelectorAll('h1').length;
      if (h1 !== 1) f.push(`${h1} h1 headings, expected 1`);
      if (!document.querySelector('meta[name=description]')) f.push('no meta description');
      document.querySelectorAll('img:not([alt])').forEach(e => f.push(`img without alt: ${e.id || e.getAttribute('src')}`));
      document.querySelectorAll('iframe:not([title])').forEach(e => { if (e.src) f.push(`iframe without title: ${new URL(e.src).host}`); });
      document.querySelectorAll('a[href^="#"]').forEach(a => {
        const id = a.getAttribute('href').slice(1);
        if (id && !document.getElementById(id)) f.push(`broken anchor #${id}`);
      });
      return f;
    });
    found.forEach(add);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    if (sw > width) add(`content is ${sw}px wide on a ${width}px screen`);
    await page.screenshot({ path: path.join(out, `${name.replace('/index.html', '').replace('.html', '').replace(/\//g, '_')}-${width}.png`), fullPage: true });
    await page.close();
  };
  // A few pages at a time: faster, without starving small machines.
  const jobs = pages.flatMap(name => [390, 768, 1440].map(width => ({ name, width })));
  const workers = Math.min(8, os.cpus().length * 2);
  await Promise.all(Array.from({ length: workers }, async () => { while (jobs.length) await check(jobs.shift()); }));
  await browser.close();
  server.close();
  console.log(`Screenshots: ${path.resolve(out)}`);
  console.log(problems.size ? [...problems].sort().map(p => `- ${p}`).join('\n') : 'No problems found.');
  process.exitCode = problems.size ? 1 : 0;
})().catch(e => { console.error(e); process.exit(2); });
