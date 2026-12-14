// Release gate: checks the built site and extension against the promises in the privacy policy
// and store listing. Run after `npm run build && npm run build:ext`. Optional arg: a git tag (v1.0.0).
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const errors = [];
const fail = (m) => errors.push(m);
const read = (p) => readFileSync(p, 'utf8');
const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

const GEMINI = 'https://generativelanguage.googleapis.com';
const pkg = JSON.parse(read('package.json'));
const manifest = JSON.parse(read('dist-ext/manifest.json'));
const srcManifest = JSON.parse(read('src/extension/public/manifest.json'));

// 1. Versions agree (and match the tag when releasing)
if (pkg.version !== manifest.version) fail(`package.json ${pkg.version} != dist-ext manifest ${manifest.version}`);
if (srcManifest.version !== manifest.version) fail('source manifest and built manifest differ (stale dist-ext?)');
const tag = process.argv[2];
if (tag && tag !== `v${pkg.version}`) fail(`tag ${tag} != v${pkg.version}`);

// 2. Extension permissions stay minimal
const perms = [...(manifest.permissions || [])].sort().join(',');
if (perms !== 'sidePanel,storage') fail(`permissions changed: [${perms}] (expected sidePanel,storage)`);
if (manifest.host_permissions?.length) fail('host_permissions added');
if (manifest.optional_permissions?.length) fail('optional_permissions added');
const matches = (manifest.content_scripts || []).flatMap((c) => c.matches);
if (matches.some((m) => m !== 'https://www.linkedin.com/*')) fail(`content script matches widened: ${matches}`);

// 3. CSP: connect-src only Gemini, no remote script
const csp = manifest.content_security_policy?.extension_pages || '';
if (!/connect-src https:\/\/generativelanguage\.googleapis\.com(;|$)/.test(csp)) fail('extension CSP connect-src is not Gemini-only');
if (/unsafe-(eval|inline)|script-src[^;]*https?:/.test(csp)) fail('extension CSP allows unsafe or remote scripts');

// 4. Every file the manifest points at exists
const refs = [manifest.background?.service_worker, manifest.side_panel?.default_path,
  ...(manifest.content_scripts || []).flatMap((c) => c.js || []),
  ...Object.values(manifest.icons || {}), ...Object.values(manifest.action?.default_icon || {})].filter(Boolean);
for (const r of refs) if (!existsSync(join('dist-ext', r))) fail(`manifest references missing file: ${r}`);

// 5. Built output: no eval, no remote code, network only to Gemini
for (const dir of ['dist', 'dist-ext']) {
  for (const f of walk(dir).filter((p) => /\.(js|html|css)$/.test(p))) {
    const s = read(f);
    if (/\beval\s*\(|new Function\s*\(/.test(s)) fail(`${f}: eval / new Function`);
    if (f.endsWith('.html') && /<(script|link)[^>]+(src|href)=["']https?:/i.test(s)) fail(`${f}: remote script/link tag`);
    if (/\.js$/.test(f)) {
      for (const m of s.matchAll(/\b(?:fetch|XMLHttpRequest[^;]{0,40}open|WebSocket|sendBeacon)\(\s*[`"']https?:\/\/[^`"'/]+/g)) {
        if (!m[0].includes(GEMINI.slice(8))) fail(`${f}: network call to ${m[0].slice(-60)}`);
      }
    }
  }
}

// 6. Site: CSP meta, privacy page, Pages-safe asset paths
if (!existsSync('dist/privacy.html')) fail('dist/privacy.html missing');
const index = read('dist/index.html');
if (!/http-equiv="Content-Security-Policy"/.test(index)) fail('dist/index.html lost its CSP meta tag');
if (!index.includes(`connect-src ${GEMINI}`)) fail('site CSP connect-src is not Gemini-only');
if (/(src|href)="\/(?!scrollstop\/)[^"]/.test(index)) fail('absolute asset path outside /scrollstop/ (breaks on Pages)');

// 7. src/core stays dependency-free
for (const f of walk('src/core').filter((p) => p.endsWith('.js'))) {
  for (const m of read(f).matchAll(/^\s*(?:import\b[^'"\n]*?from\s*|import\s*\(?\s*|export\b[^'"\n]*?from\s*)['"]([^'"]+)['"]/gm)) {
    if (!m[1].startsWith('.')) fail(`${f}: external import "${m[1]}"`);
  }
}

if (errors.length) {
  console.error(`verify-build: ${errors.length} problem(s)\n - ${errors.join('\n - ')}`);
  process.exit(1);
}
console.log(`verify-build: OK (v${pkg.version}, ${refs.length} manifest refs, permissions ${perms})`);
