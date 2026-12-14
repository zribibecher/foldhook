import { defineConfig } from 'vite';
import { resolve } from 'path';

// Content scripts can't be ES modules: bundle content.ts into one IIFE file.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(import.meta.dirname, 'dist-ext'),
    emptyOutDir: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/extension/content.ts'),
      name: 'FoldhookContent',
      formats: ['iife'],
      fileName: () => 'content.js'
    }
  }
});
