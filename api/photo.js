import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { checkAuth, list, putAny, readText } from './_store.js';
import { verifier } from '../photo/verifier.js';

// The shared store can be public. Only put a sealed key there and keep it
// separate from the designs and the public, encrypted static assets.
const prefix = 'photo/' + verifier + '/';
const derive = promisify(scrypt);
const matches = key => createHash('sha256').update(key).digest('hex') === verifier;

async function wrappingKey(salt) {
  return derive(process.env.ADMIN_KEY || process.env.APP_PASSCODE, salt, 32);
}

async function seal(key) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', await wrappingKey(salt), iv);
  return Buffer.concat([salt, iv, cipher.update(key), cipher.final(), cipher.getAuthTag()]).toString('base64');
}

async function unseal(text) {
  const bytes = Buffer.from(text, 'base64');
  if (bytes.length !== 76) return null;
  const wrapping = await wrappingKey(bytes.subarray(0, 16));
  const decipher = createDecipheriv('aes-256-gcm', wrapping, bytes.subarray(16, 28));
  decipher.setAuthTag(bytes.subarray(60));
  try {
    const key = Buffer.concat([decipher.update(bytes.subarray(28, 60)), decipher.final()]);
    return matches(key) ? key.toString('base64url') : null;
  } catch {
    // A rotated server secret requires a fresh activation.
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!checkAuth(req, res)) return;
  try {
    if (req.method === 'GET') {
      const { blobs } = await list({ prefix, limit: 1 });
      const key = blobs.length ? await unseal(await readText(blobs[0].url)) : null;
      return res.status(200).json({ key });
    }
    if (req.method === 'PUT') {
      const value = req.body?.key;
      if (typeof value !== 'string' || !/^[\w-]{43}$/.test(value) || !matches(Buffer.from(value, 'base64url'))) {
        return res.status(400).json({ error: 'This key does not match the model.' });
      }
      const sealed = await seal(Buffer.from(value, 'base64url'));
      await putAny(prefix + 'access.txt', sealed, {
        allowOverwrite: true, addRandomSuffix: false, contentType: 'text/plain', cacheControlMaxAge: 60,
      });
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, PUT');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch {
    return res.status(500).json({ error: 'Could not reach the model store.' });
  }
}
