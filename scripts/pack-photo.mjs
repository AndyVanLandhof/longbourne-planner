// Run locally with private source files. Only the sealed assets and a verifier belong in Git.
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { basename } from 'node:path';
import { rooms, scenes } from '../photo/scenes.js';

const [bimx, glb, ...images] = process.argv.slice(2);
const viewsOnly = glb === '--views';
if (!glb || (viewsOnly ? !images.length : images.length < 3))
  throw Error('Expected original.bimx model.glb garden.webp lawn.webp doorway.webp [rooms…] or original.bimx --views file.webp …');
const assets = new Map();
const views = new Set([...Object.keys(scenes), ...Object.keys(rooms)]);
if (!viewsOnly) assets.set('model', glb);
for (const [i, path] of images.entries()) {
  const name = (!viewsOnly && ['garden', 'lawn', 'doorway'][i]) || basename(path, '.webp');
  if (!views.has(name) || assets.has(name))
    throw Error('Invalid or duplicate view name: ' + name);
  assets.set(name, path);
}
const key = createHash('sha256').update('Longbourne photo v1\0').update(await readFile(bimx)).digest();
const verifier = createHash('sha256').update(key).digest('hex');
if (verifier !== (await import('../photo/verifier.js')).verifier) {
  if (viewsOnly) throw Error('Choose the same BIMx export as the installed model.');
  const missing = [...views].filter(name => !assets.has(name));
  if (missing.length) throw Error('A new BIMx export needs all images. Missing: ' + missing.join(', '));
}
await mkdir('photo/assets', { recursive: true });
for (const [name, path] of assets) {
  const bytes = await readFile(path);
  if (name !== 'model' && (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP'))
    throw Error('Expected a WebP image for ' + name);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(name));
  const data = name === 'model' ? gzipSync(bytes, { level: 9 }) : bytes;
  const sealed = Buffer.concat([iv, cipher.update(data), cipher.final(), cipher.getAuthTag()]);
  await writeFile('photo/assets/' + name + '.bin', sealed);
}
if (!viewsOnly) await writeFile('photo/verifier.js', 'export const verifier = ' + JSON.stringify(verifier) + ';\n');
