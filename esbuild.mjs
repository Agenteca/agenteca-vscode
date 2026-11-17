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
