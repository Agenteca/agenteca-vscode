import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';

// A single CommonJS file: the ahub client is bundled, `vscode` is provided by the editor.
await build({
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.js',
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node20',
  external: ['vscode'],
  sourcemap: true,
  minify: process.argv.includes('--production'),
  logLevel: 'info',
});

// Script of the webviews: runs in the browser of the editor, with no access to Node.
await build({
  entryPoints: ['webview/main.ts'],
  outfile: 'dist/webview.js',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  sourcemap: false,
  minify: process.argv.includes('--production'),
  logLevel: 'info',
});

// ahub itself, in one file (built by @agenteca/cli): the extension runs it with the Node.js of the
// editor, so its users install nothing else. Its license notices travel with it.
const cliDist = path.dirname(createRequire(import.meta.url).resolve('@agenteca/cli'));
await mkdir('dist/ahub', { recursive: true });
for (const file of ['ahub.cjs', 'ahub.cjs.LEGAL.txt']) {
  await copyFile(path.join(cliDist, '..', 'bundle', file), path.join('dist', 'ahub', file));
}
