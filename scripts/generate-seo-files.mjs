import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const configPath = path.join(rootDir, 'site.config.json');
const publicDir = path.join(rootDir, 'public');

const siteConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const rawUrl = (process.env.SITE_URL || siteConfig.siteUrl || 'https://chainburst.vercel.app').trim();
const siteUrl = rawUrl.replace(/\/+$/, '');
const siteName = siteConfig.siteName || 'Detonaut: Chain Reaction Survivors';
const shortName = siteConfig.shortName || 'Detonaut';
const todayIso = new Date().toISOString().slice(0, 10);

fs.mkdirSync(publicDir, { recursive: true });

// 1. robots.txt (allows all crawlers and all render assets)
const robotsTxt = `User-agent: *
Allow: /

Sitemap: ${siteUrl}/sitemap.xml
`;
fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsTxt, 'utf8');

// 2. sitemap.xml (single canonical homepage URL with accurate build-time lastmod)
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${siteUrl}/</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf8');

// 3. site.webmanifest
const manifest = {
  name: siteName,
  short_name: shortName,
  description:
    'Free browser-based top-down geometric arena survivor-roguelite where 5 elemental modifiers fuse into 7 explosive chain-reaction combos.',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'any',
  background_color: siteConfig.backgroundColor,
  theme_color: siteConfig.themeColor,
  categories: ['games', 'entertainment'],
  icons: [
    {
      src: './icon-192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: './icon-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: './icon-512-maskable.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};
fs.writeFileSync(
  path.join(publicDir, 'site.webmanifest'),
  `${JSON.stringify(manifest, null, 2)}\n`,
  'utf8'
);

// 4. Custom 404.html (noindex, styled in Detonaut's 4-color palette, link back to game)
const notFoundHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>404 — Page Not Found | ${siteName}</title>
    <meta name="robots" content="noindex, follow" />
    <meta name="theme-color" content="${siteConfig.themeColor}" />
    <meta name="color-scheme" content="dark" />
    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <style>
      :root { color-scheme: dark; }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        min-height: 100%;
        background-color: #280f0f;
        color: #f4e6c3;
        font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
      }
      main {
        width: 100%;
        max-width: 480px;
        background: #3a1616;
        border: 1px solid #aa6b3f;
        border-radius: 10px;
        padding: 32px 28px;
        text-align: center;
      }
      .code {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 14px;
        letter-spacing: 0.16em;
        color: #d8b773;
        margin: 0 0 8px;
      }
      h1 {
        margin: 0 0 12px;
        font-size: 28px;
        line-height: 1.2;
        color: #f4e6c3;
      }
      p {
        margin: 0 0 24px;
        font-size: 15px;
        line-height: 1.6;
        color: rgba(244, 230, 195, 0.85);
      }
      a.cta {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 46px;
        padding: 12px 24px;
        background: #d8b773;
        color: #280f0f;
        font-weight: 700;
        font-size: 15px;
        text-decoration: none;
        border-radius: 6px;
        transition: background-color 150ms ease;
      }
      a.cta:hover, a.cta:focus-visible {
        background: #f4e6c3;
        outline: 2px solid #f4e6c3;
        outline-offset: 2px;
      }
    </style>
  </head>
  <body>
    <main>
      <p class="code">ERROR 404</p>
      <h1>Arena Sector Not Found</h1>
      <p>
        The page you requested does not exist. Jump back into ${siteName} to play the free browser
        survivor-roguelite.
      </p>
      <a class="cta" href="/">Play ${shortName}</a>
    </main>
  </body>
</html>
`;
fs.writeFileSync(path.join(publicDir, '404.html'), notFoundHtml, 'utf8');

console.log(`Generated SEO files for ${siteName} at ${siteUrl} (lastmod ${todayIso})`);
