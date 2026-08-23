/**
 * Bundles the whole game into one self-contained HTML file.
 *
 * Useful for hosting anywhere that serves a single document (an Artifact page,
 * a file dropped in a chat, an offline copy on a phone). Everything — data,
 * sprites, styles, code — is inlined, so the result has zero network
 * dependencies.
 *
 *   node tools/build-single.mjs
 *   → dist/kanto-arena-manager.html
 */
import fs from 'fs';
import path from 'path';
import esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'dist');

// `--artifact` emits fragment HTML (no document tags) for hosts that supply
// their own <!doctype>/<head>/<body> skeleton, and drops the service-worker
// registration, which has nothing to register against in a single file.
const ARTIFACT = process.argv.includes('--artifact');

const bundle = await esbuild.build({
  entryPoints: [path.join(ROOT, 'src/ui/app.js')],
  bundle: true, write: false, format: 'iife', target: 'es2021',
  minify: true, legalComments: 'none',
  define: { __SINGLE_FILE__: 'true' },
});
const js = bundle.outputFiles[0].text;
const css = fs.readFileSync(path.join(ROOT, 'src/ui/style.css'), 'utf8');

if (ARTIFACT) {
  const fragment = `<title>Kanto Arena Manager</title>
<style>${css}</style>
<div id="app" class="app"><div class="boot">Chargement…</div></div>
<script>${js}</script>`;
  fs.mkdirSync(OUT, { recursive: true });
  const f = path.join(OUT, 'artifact.html');
  fs.writeFileSync(f, fragment);
  console.log(`${path.relative(ROOT, f)} — ${(fragment.length / 1024 / 1024).toFixed(2)} MB (fragment)`);
  process.exit(0);
}

const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1, user-scalable=no">
<meta name="theme-color" content="#0b0e14">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>Kanto Arena Manager</title>
<style>${css}</style>
</head>
<body>
<div id="app" class="app"><div class="boot">Chargement…</div></div>
<script>${js}</script>
</body>
</html>`;

fs.mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, 'kanto-arena-manager.html');
fs.writeFileSync(file, html);
console.log(`${path.relative(ROOT, file)} — ${(html.length / 1024 / 1024).toFixed(2)} MB`);
