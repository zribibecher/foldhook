import { defineConfig } from 'vite';
import { resolve } from 'path';
import { readFileSync, writeFileSync } from 'fs';
import preact from '@preact/preset-vite';
import tailwindcss from '@tailwindcss/vite';

// Extension pages (side panel). Load dist-ext/ via chrome://extensions → Load unpacked.
// FOLDHOOK_NO_CONTENT=1 builds the side-panel-only extension: no content script, no linkedin.com host match,
// no Insert button. `npm run build:ext:panel` runs it.
const withContentScript = process.env.FOLDHOOK_NO_CONTENT !== '1';

const stripContentScript = () => ({
  name: 'foldhook-strip-content-script',
  closeBundle() {
    if (withContentScript) return;
    const file = resolve(import.meta.dirname, 'dist-ext/manifest.json');
    const manifest = JSON.parse(readFileSync(file, 'utf8'));
    delete manifest.content_scripts;
    writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
  }
});

export default defineConfig({
  define: { __CONTENT_SCRIPT__: JSON.stringify(withContentScript) },
  root: 'src/extension',
  base: './',
  publicDir: resolve(import.meta.dirname, 'src/extension/public'),
  plugins: [preact(), tailwindcss(), stripContentScript()],
  build: {
    outDir: resolve(import.meta.dirname, 'dist-ext'),
    emptyOutDir: true,
    rolldownOptions: { input: { sidepanel: resolve(import.meta.dirname, 'src/extension/sidepanel.html') } }
  }
});
