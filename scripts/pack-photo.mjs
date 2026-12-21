// Run locally with private source files. Only the sealed assets and a verifier belong in Git.
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const [bimx, glb, garden, lawn, doorway] = process.argv.slice(2);
if (!doorway) throw Error('Expected original.bimx model.glb garden.webp lawn.webp doorway.webp');
const key = createHash('sha256').update('Longbourne photo v1\0').update(await readFile(bimx)).digest();
const verifier = createHash('sha256').update(key).digest('hex');
await mkdir('photo/assets', { recursive: true });
for (const [name, path] of Object.entries({ garden, lawn, doorway, model: glb })) {
  const bytes = await readFile(path);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(name));
  const data = name === 'model' ? gzipSync(bytes, { level: 9 }) : bytes;
  const sealed = Buffer.concat([iv, cipher.update(data), cipher.final(), cipher.getAuthTag()]);
  await writeFile('photo/assets/' + name + '.bin', sealed);
}
await writeFile('photo/verifier.js', 'export const verifier = ' + JSON.stringify(verifier) + ';\n');
