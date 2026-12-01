# Detonaut: Chain Reaction Survivors — Production SEO & Web Performance Report

## 1. Before vs. After Lighthouse Scores

| Category / Metric | Baseline (Live Mobile) | After (Prod Mobile) | After (Prod Desktop) | Target |
| :--- | :---: | :---: | :---: | :---: |
| **Performance** | 80 | **94** (+14) | **100** | 90+ |
| **Accessibility** | 93 | **100** (+7) | **100** | 95+ |
| **Best Practices** | 100 | **100** | **100** | 95+ |
| **SEO** | 100* | **100** | **100** | 100 |
| First Contentful Paint (FCP) | 1.1 s | **0.8 s** | **0.2 s** | < 1.8 s |
| Largest Contentful Paint (LCP) | 1.1 s | **1.5 s** | **0.4 s** | < 2.5 s |
| Total Blocking Time (TBT) | 870 ms | **290 ms** (-67%) | **0 ms** | < 300 ms |
| Cumulative Layout Shift (CLS) | 0 | **0** | **0** | < 0.1 |
| Speed Index | 2.0 s | **1.2 s** | **0.7 s** | < 3.4 s |

*\*Baseline Lighthouse checked only basic technical heuristics; raw HTML previously lacked canonical URL, Open Graph/Twitter cards, OG image, JSON-LD structured data, `robots.txt`, `sitemap.xml`, `site.webmanifest`, multi-size favicons, custom `404.html`, `<h1>`, and crawlable body content.*

---

## 2. Files Added & Modified

| File | Action | Purpose |
| :--- | :--- | :--- |
| `site.config.json` | Added | Single source of truth for canonical `siteUrl` (`https://chainburst.vercel.app`), `siteName`, `locale`, `themeColor`, and `backgroundColor`. |
| `scripts/generate-seo-files.mjs` | Added | Build-time generator (run automatically via `prebuild`) producing `public/robots.txt`, `public/sitemap.xml` (with ISO `<lastmod>`), `public/site.webmanifest`, and `public/404.html` from `site.config.json` or `SITE_URL`. |
| `scripts/verify-seo.mjs` | Added | Automated validation script verifying built HTML tags, length bounds, zero duplicates, valid JSON-LD syntax, FAQ parity with visible HTML, `robots.txt`, `sitemap.xml`, `site.webmanifest`, `404.html`, favicons, and `og-image.png` size (< 300 KB). |
| `index.html` | Updated | Added 54-char `<title>`, 148-char meta description, canonical URL, `meta robots`, complete Open Graph + Twitter card tags, accessible viewport (`width=device-width, initial-scale=1, viewport-fit=cover`), icon/manifest links, JSON-LD `@graph` (`VideoGame`/`WebApplication`, `WebSite`, `Organization`, `FAQPage`), critical inline CSS, skip-to-guide link, `<noscript>` fallback, and static crawlable Game Guide (`<h1>`, How to Play, Controls, Elements & Combos, Features, FAQ). |
| `vite.config.ts` | Updated | Added build/dev HTML plugin injecting centralized `SITE_URL`, plus Rollup `manualChunks` (`react-vendor`, `game-engine`) while preserving `base: './'` for itch.io compatibility. |
| `package.json` | Updated | Added `seo:generate` and `prebuild` hooks; enforced `NODE_ENV=production` in `npm run build` so production bundles always minify React and Vite chunks. |
| `vercel.json` | Updated | Enabled `cleanUrls: true` and `trailingSlash: false`; added security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy` with `frame-ancestors` permitting itch.io embedding) and tailored `Cache-Control` rules for HTML, hashed `/assets/*`, icons/manifest, and `robots.txt`/`sitemap.xml`. |
| `src/App.tsx` | Updated | Code-split secondary UI overlays (`Hud`, `WeaponSelect`, `LevelUp`, `Pause`, `GameOver`, `Shop`, `Codex`, `Settings`, `DebugOverlay`) via `React.lazy`, lazily mounted `GameEngine` on first interaction/idle fallback (instant on `?autostart=1`), added `<canvas aria-label="Detonaut: Chain Reaction Survivors game canvas" role="img">` with fallback text, and locked viewport scroll (`data-locked="true"`) during gameplay/modals while keeping the guide scrollable from the title screen. |
| `src/index.css` | Updated | Enabled scrolling to `#game-guide` on the title screen while keeping `body[data-locked="true"]` locked during gameplay, `touch-action: manipulation` on `body`, `touch-action: none` on `canvas`, high-contrast `focus-visible` outlines, and `prefers-reduced-motion` support. |
| `src/ui/Title.tsx` | Updated | Scoped Title overlay to the `100dvh` stage, updated emblem/wordmark to **Detonaut: Chain Reaction Survivors**, added accessible `Guide & FAQ` anchor link (`#game-guide`), and guarded `Enter`/`Space` start shortcuts when interactive controls are focused or scrolled down. |
| `src/ui/Settings.tsx` | Updated | Added explicit `aria-label` attributes to all `role="switch"` toggle controls. |
| `src/game/render.ts` | Updated | Deferred offscreen sprite cache construction (`ensureSpriteCache()`) until the first gameplay frame (idle title showcase draws zero entity sprites). Zero change to gameplay or visuals. |
| `src/game/engine.ts` | Updated | Respected `prefers-reduced-motion` and paused idle ambient redraws when `document.hidden` is true, pacing ambient title frames to 30 FPS while leaving active 60 Hz gameplay untouched. |
| `public/og-image.png` | Added | Custom 1200×630 PNG social card rendered with Detonaut's geometric starburst emblem, wordmark, and 4-color palette. |
| `public/favicon.ico`, `favicon-32x32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png` | Added | Full cross-platform favicon and PWA/maskable icon set generated from the Detonaut vector starburst emblem. |
| `public/robots.txt`, `sitemap.xml`, `site.webmanifest`, `404.html` | Added | Generated crawl/index files, web manifest, and branded `noindex` 404 page linking back to `/`. |
| `metadata.json`, `.env.example`, `.gitignore` | Updated | Synced app description, documented optional `SITE_URL` override, and ignored temporary Lighthouse JSON reports. |

---

## 3. Verified Production Checks

- **Raw HTML (No JS)**: Confirmed via `curl` that `<title>`, `<meta name="description">`, `<link rel="canonical">`, full Open Graph & Twitter tags, JSON-LD `@graph`, one `<h1>`, all 5 guide sections, and `<noscript>` render directly in raw HTML.
- **HTTP 200 Endpoint Verification**: Confirmed `/`, `/robots.txt`, `/sitemap.xml`, `/site.webmanifest`, `/og-image.png`, `/favicon.ico`, `/favicon.svg`, `/favicon-32x32.png`, `/apple-touch-icon.png`, `/icon-192.png`, `/icon-512.png`, `/icon-512-maskable.png`, `/404.html`, and `/google4066e37883fd9916.html` all return HTTP `200` with accurate MIME types.
- **Automated Tests & JSON-LD Validation**: `npm test` (`7/7` gameplay tests) and `node scripts/verify-seo.mjs` pass cleanly; `tsc --noEmit` reports zero errors.
- **Browser Verification (Desktop 1440×900 & Mobile 390×844)**: Verified title screen, scrolling to `#game-guide`, starting a Free Run, weapon selection, active gameplay HUD timer, `Escape` pause, zero horizontal overflow on mobile, and **0 console errors / 0 warnings**.
- **HSTS & Compression**: Live Vercel headers confirmed `strict-transport-security: max-age=63072000; includeSubDomains; preload` and automatic edge Brotli/gzip compression.

---

## 4. Assumptions & Architectural Decisions

1. **Single-Page Architecture**: Detonaut: Chain Reaction Survivors is intentionally a focused single-page HTML5 arena game. Instead of splitting thin pages (`/how-to-play`, `/elements`, `/about`), all rich player documentation, controls, 5 elements, 7 combos, and 5 FAQs live directly in semantic HTML below the title stage on `/` so authority and crawlability consolidate on one strong canonical URL.
2. **Analytics Intentionally Omitted**: Adding Vercel Web Analytics (`/_vercel/insights/script.js`) would introduce a runtime network request (violating the game's zero-network-request architecture and causing 404 console errors when hosted on itch.io). If you want cookieless analytics strictly on Vercel later, enable **Web Analytics** in the Vercel dashboard and add `@vercel/analytics` conditionally on `window.location.hostname.endsWith('vercel.app')` (or your custom domain), plus a short privacy note.
3. **CSP `frame-ancestors`**: `vercel.json` intentionally sets `frame-ancestors 'self' https://*.itch.io https://itch.io https://*.hwcdn.net` rather than `X-Frame-Options: DENY` so Detonaut remains embeddable on itch.io while blocking unauthorized clickjacking embeds.
4. **Git Branching Note**: This AI Studio workspace does not contain a local `.git` repository; push changes to GitHub (on your chosen branch such as `seo/production-optimization` or `main`) using the top-right GitHub sync button.

---

## 5. Manual Post-Deploy Steps (For You)

1. **Deploy & Verify in Google Search Console**:
   - Push these changes to GitHub so Vercel deploys them to `https://chainburst.vercel.app/`.
   - In Google Search Console, verify ownership using the existing `/google4066e37883fd9916.html` file, submit `https://chainburst.vercel.app/sitemap.xml` under **Sitemaps**, and use **URL Inspection → Request Indexing** on `https://chainburst.vercel.app/`.
2. **Submit to Bing Webmaster Tools (and IndexNow)**:
   - Import your verified Google Search Console property into [Bing Webmaster Tools](https://www.bing.com/webmasters) and submit `sitemap.xml` (optionally enable IndexNow for faster Bing/DuckDuckGo/Yandex discovery).
3. **Validate Live Production URL**:
   - Run `https://chainburst.vercel.app/` through:
     - [Google Rich Results Test](https://search.google.com/test/rich-results) (confirm `VideoGame` / `WebApplication` and `FAQPage` parse cleanly).
     - [PageSpeed Insights](https://pagespeed.web.dev/) (confirm real-edge Mobile & Desktop CWV).
     - [OpenGraph.xyz](https://www.opengraph.xyz/) / Facebook Sharing Debugger / LinkedIn Post Inspector / X Card Validator (confirm the 1200×630 `og-image.png` renders cleanly).
4. **Switch to a Custom Domain (Strongly Recommended)**:
   - A `*.vercel.app` subdomain carries less domain authority and trust than a dedicated domain (e.g., `detonaut.com` or `playdetonaut.com`).
   - Once you connect a custom domain in Vercel (with `www` redirecting to the apex domain), update **one single line** in `site.config.json`:
     ```json
     "siteUrl": "https://your-custom-domain.com"
     ```
     (Or set the `SITE_URL` environment variable in Vercel.) Rebuilding automatically updates the canonical tag, Open Graph/Twitter URLs, JSON-LD URLs, `robots.txt`, and `sitemap.xml`.
5. **Distribution & Backlinks (High-Impact Growth for Web Games)**:
   - Upload the `dist/` zip to **itch.io** (HTML5 embed) and link back to your main site.
   - Submit to **Newgrounds**, **CrazyGames**, and **Poki** (high-authority gaming portals).
   - Share a short gameplay clip showing an elemental combo chain reaction (e.g., Shatter + Napalm or Storm + Cluster) on **r/WebGames**, **r/roguelites**, **r/survivorslikes**, **Hacker News ("Show HN")**, **Product Hunt**, and an itch.io devlog.
