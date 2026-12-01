import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';

interface SiteConfig {
  siteUrl: string;
}

function loadSiteUrl(): string {
  const configPath = path.resolve(import.meta.dirname, 'site.config.json');
  const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as SiteConfig;
  const raw = (process.env.SITE_URL || parsed.siteUrl || 'https://chainburst.vercel.app').trim();
  return raw.replace(/\/+$/, '');
}

function chainburstSeoPlugin(siteUrl: string): Plugin {
  return {
    name: 'chainburst-seo-url-inject',
    transformIndexHtml(html) {
      return html.replace(/__SITE_URL__/g, siteUrl);
    },
  };
}

export default defineConfig(() => {
  const siteUrl = loadSiteUrl();

  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      chainburstSeoPlugin(siteUrl),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      target: 'es2020',
      sourcemap: false,
      minify: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
              return 'react-vendor';
            }
            if (id.includes('/src/game/')) {
              return 'game-engine';
            }
          },
        },
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
