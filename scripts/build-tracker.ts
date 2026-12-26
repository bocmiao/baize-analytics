import { build } from 'esbuild';
import { mkdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const outDir = resolve('dist/tracker');
mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: [resolve('packages/tracker/src/browser.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  outfile: resolve(outDir, 'tracker.js'),
  banner: {
    js: '/* Baize Analytics Tracker v2.0.0 | MIT License */',
  },
});

const raw = readFileSync(resolve(outDir, 'tracker.js'));
const gzipped = gzipSync(raw);
console.log(
  `[build:tracker] tracker.js built (${(statSync(resolve(outDir, 'tracker.js')).size / 1024).toFixed(2)} KB raw, ${(gzipped.length / 1024).toFixed(2)} KB gzipped)`,
);
