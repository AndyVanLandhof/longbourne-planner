import { build } from 'esbuild';
import { copyFile, cp, mkdir, readFile } from 'node:fs/promises';

// Leave the planner and Vercel functions independent of the WebGL bundle.
await mkdir('dist/photo', { recursive: true });
await copyFile('index.html', 'dist/index.html');
await cp('photo/assets', 'dist/photo/assets', { recursive: true });
await build({
  entryPoints: ['photo/view.js'], outdir: 'dist/photo', bundle: true, splitting: true,
  format: 'esm', minify: true, target: 'es2020', loader: { '.html': 'text', '.css': 'text', '.svg': 'text', '.hdr': 'file', '.bin': 'file' },
  banner: { js: '/*\nMeshoptimizer decoder · Copyright (C) 2016-2022, by Arseny Kapoulkine\n'
    + await readFile('node_modules/three/LICENSE', 'utf8') + '\nthree-mesh-bvh\n'
    + await readFile('node_modules/three-mesh-bvh/LICENSE', 'utf8') + '*/' },
  logLevel: 'info',
});
