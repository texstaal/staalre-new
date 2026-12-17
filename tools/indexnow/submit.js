// Submit staalre.com URLs to IndexNow (Bing, Yandex, Seznam, Naver...).
// Google does not use IndexNow; request indexing in Search Console for Google.
//
// Usage (from the site root):
//   node tools/indexnow/submit.js --since 2026-12-17   all sitemap URLs with lastmod >= date
//   node tools/indexnow/submit.js /nl/aanhuurmakelaar /services   specific paths or full URLs
//   add --dry-run to print the payload without sending
//
// The key is the 32-hex-character <key>.txt file in the site root, which must be live
// at https://www.staalre.com/<key>.txt before submitting.
const fs = require('fs');
const path = require('path');

const HOST = 'www.staalre.com';
const ROOT = path.resolve(__dirname, '..', '..');

const keyFile = fs.readdirSync(ROOT).find(f => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) { console.error('No IndexNow key file (<32 hex>.txt) in the site root.'); process.exit(1); }
const key = fs.readFileSync(path.join(ROOT, keyFile), 'utf8').trim();

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
let urls = [];
const si = args.indexOf('--since');
if (si !== -1) {
  const since = args[si + 1];
  const xml = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  for (const m of xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)) {
    if (m[2].slice(0, 10) >= since) urls.push(m[1].trim());
  }
} else {
  urls = args.filter(a => !a.startsWith('--')).map(a => a.startsWith('http') ? a : `https://${HOST}${a.startsWith('/') ? '' : '/'}${a}`);
}
urls = [...new Set(urls)];
if (!urls.length) { console.error('No URLs to submit.'); process.exit(1); }

const body = { host: HOST, key, keyLocation: `https://${HOST}/${keyFile}`, urlList: urls };
console.log(`${urls.length} URL(s):\n  ` + urls.join('\n  '));
if (dry) { console.log(JSON.stringify(body, null, 2)); process.exit(0); }

(async () => {
  const live = await fetch(body.keyLocation).then(r => r.ok ? r.text() : '').catch(() => '');
  if (live.trim() !== key) { console.error(`Key file is not live yet at ${body.keyLocation}. Deploy first.`); process.exit(1); }
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  });
  // 200 = accepted, 202 = accepted (key validation pending)
  console.log(`IndexNow responded ${res.status} ${res.statusText}`);
  if (res.status >= 300) { console.error(await res.text()); process.exit(1); }
})();
