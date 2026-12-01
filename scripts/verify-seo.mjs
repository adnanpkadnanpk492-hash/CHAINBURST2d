import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const distDir = path.join(rootDir, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(rootDir, 'site.config.json'), 'utf8'));
const siteUrl = (process.env.SITE_URL || config.siteUrl).trim().replace(/\/+$/, '');

function readText(relPath) {
  const full = path.join(distDir, relPath);
  assert.ok(fs.existsSync(full), `Missing build output: dist/${relPath}`);
  return fs.readFileSync(full, 'utf8');
}

const html = readText('index.html');

// 1. Ensure no unreplaced placeholders
assert.ok(!html.includes('__SITE_URL__'), 'Unreplaced __SITE_URL__ placeholder found in dist/index.html');

// 2. Ensure single <title>, single meta description, single canonical, single <h1>
const titleMatches = [...html.matchAll(/<title>([^<]+)<\/title>/gi)];
assert.equal(titleMatches.length, 1, `Expected 1 <title>, found ${titleMatches.length}`);
const title = titleMatches[0][1].trim();
assert.ok(title.length >= 45 && title.length <= 65, `Title length out of range (${title.length}): ${title}`);

const descMatches = [...html.matchAll(/<meta\s+name="description"[^>]*content="([^"]+)"/gi)];
assert.equal(descMatches.length, 1, `Expected 1 meta description, found ${descMatches.length}`);
const desc = descMatches[0][1].trim();
assert.ok(desc.length >= 130 && desc.length <= 165, `Meta description length out of range (${desc.length}): ${desc}`);

const canonicalMatches = [...html.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"/gi)];
assert.equal(canonicalMatches.length, 1, `Expected 1 canonical link, found ${canonicalMatches.length}`);
assert.equal(canonicalMatches[0][1], `${siteUrl}/`, 'Canonical URL mismatch');

const h1Matches = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
assert.equal(h1Matches.length, 1, `Expected 1 <h1>, found ${h1Matches.length}`);

// 3. Ensure viewport has no maximum-scale or user-scalable=no
const viewportMatch = html.match(/<meta\s+name="viewport"\s+content="([^"]+)"/i);
assert.ok(viewportMatch, 'Missing viewport meta tag');
assert.ok(!/maximum-scale/i.test(viewportMatch[1]), 'Viewport must not contain maximum-scale');
assert.ok(!/user-scalable/i.test(viewportMatch[1]), 'Viewport must not contain user-scalable');

// 4. Ensure robots meta is index, follow (no accidental noindex)
const robotsMeta = html.match(/<meta\s+name="robots"[^>]*content="([^"]+)"/i);
assert.ok(robotsMeta, 'Missing meta robots');
assert.ok(robotsMeta[1].includes('index') && robotsMeta[1].includes('follow'), 'meta robots must allow indexing');
assert.ok(!robotsMeta[1].includes('noindex'), 'Production index.html must NOT contain noindex');

// 5. Required OpenGraph & Twitter tags with absolute URLs
for (const prop of [
  'og:type',
  'og:site_name',
  'og:locale',
  'og:url',
  'og:title',
  'og:description',
  'og:image',
  'og:image:width',
  'og:image:height',
  'og:image:alt',
]) {
  assert.ok(
    new RegExp(`property="${prop}"`, 'i').test(html),
    `Missing OpenGraph tag: ${prop}`
  );
}
for (const name of ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt']) {
  assert.ok(new RegExp(`name="${name}"`, 'i').test(html), `Missing Twitter tag: ${name}`);
}
assert.ok(html.includes(`content="${siteUrl}/og-image.png"`), 'og:image / twitter:image must use absolute URL');

// 6. Parse and validate JSON-LD structured data
const ldMatches = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
assert.equal(ldMatches.length, 1, 'Expected 1 JSON-LD script block');
const ld = JSON.parse(ldMatches[0][1]);
assert.equal(ld['@context'], 'https://schema.org');
assert.ok(Array.isArray(ld['@graph']), 'JSON-LD must contain @graph array');

const graphTypes = ld['@graph'].flatMap((n) => (Array.isArray(n['@type']) ? n['@type'] : [n['@type']]));
for (const reqType of ['VideoGame', 'WebApplication', 'WebSite', 'Organization', 'FAQPage']) {
  assert.ok(graphTypes.includes(reqType), `JSON-LD missing @type ${reqType}`);
}
assert.ok(!JSON.stringify(ld).includes('aggregateRating'), 'Must not include fake aggregateRating');

// Verify FAQPage entries match visible HTML questions
const faqNode = ld['@graph'].find((n) => n['@type'] === 'FAQPage');
assert.ok(faqNode && Array.isArray(faqNode.mainEntity) && faqNode.mainEntity.length >= 4);
for (const item of faqNode.mainEntity) {
  assert.ok(html.includes(item.name), `FAQ question in JSON-LD not found visibly in HTML: ${item.name}`);
}

// 7. Crawlable semantic sections + <noscript>
for (const heading of ['How to Play', 'Controls', 'Elements &amp; Combos', 'Features', 'Frequently Asked Questions']) {
  assert.ok(html.includes(heading), `Missing expected crawlable section heading: ${heading}`);
}
assert.ok(html.includes('<noscript>'), 'Missing <noscript> fallback');

// 8. robots.txt, sitemap.xml, site.webmanifest, 404.html, icons, and OG image
const robots = readText('robots.txt');
assert.ok(robots.includes('User-agent: *'));
assert.ok(robots.includes('Allow: /'));
assert.ok(robots.includes(`Sitemap: ${siteUrl}/sitemap.xml`));

const sitemap = readText('sitemap.xml');
assert.ok(sitemap.includes(`<loc>${siteUrl}/</loc>`));
assert.ok(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(sitemap));

const manifest = JSON.parse(readText('site.webmanifest'));
assert.equal(manifest.theme_color, '#280f0f');
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

const notFound = readText('404.html');
assert.ok(notFound.includes('noindex'), '404.html must include noindex');
assert.ok(notFound.includes('href="/"'), '404.html must link back to /');

for (const asset of [
  'favicon.ico',
  'favicon.svg',
  'favicon-32x32.png',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-512-maskable.png',
  'og-image.png',
  'google4066e37883fd9916.html',
]) {
  const full = path.join(distDir, asset);
  assert.ok(fs.existsSync(full), `Missing dist/${asset}`);
  assert.ok(fs.statSync(full).size > 0, `Empty dist/${asset}`);
}

const ogSizeKb = fs.statSync(path.join(distDir, 'og-image.png')).size / 1024;
assert.ok(ogSizeKb < 300, `og-image.png too large (${ogSizeKb.toFixed(1)} KB; limit 300 KB)`);

console.log(
  `SEO verification passed: title=${title.length}ch, desc=${desc.length}ch, JSON-LD=${graphTypes.join(',')}, og-image=${ogSizeKb.toFixed(1)}KB`
);
