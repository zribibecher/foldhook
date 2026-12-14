import { defineConfig } from 'vite';
import { resolve } from 'path';
import preact from '@preact/preset-vite';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'crypto';

/**
 * Content Security Policy for the built site, as a <meta> tag (GitHub Pages can't send headers).
 * Scripts only from this site plus the one inline theme script (allowed by its hash), and network
 * requests only to Google's Gemini API. Build only: the dev server injects its own scripts.
 */
function csp() {
  return {
    name: 'foldhook-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
          .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
        const policy = [
          "default-src 'self'",
          `script-src 'self' ${hashes.join(' ')}`.trim(),
          "style-src 'self'",
          "img-src 'self' data:",
          'connect-src https://generativelanguage.googleapis.com',
          "object-src 'none'",
          "base-uri 'none'",
          "form-action 'none'"
        ].join('; ');
        return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
      }
    }
  };
}

// Web studio (GitHub Pages). The extension has its own config: vite.ext.config.js
export default defineConfig({
  root: 'src/web',
  base: './',
  plugins: [preact(), tailwindcss(), csp()],
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true
  },
  server: {
    port: 3000,
    host: '127.0.0.1',
    open: false
  }
});
