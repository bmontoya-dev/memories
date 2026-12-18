// Cifra las fotos y videos optimizados y arma la carpeta "sitio" lista para publicar.
// Uso: node cifrar.mjs <carpeta-optimizada> <carpeta-sitio> <archivo-llave>
// - Si <archivo-llave> existe, reutiliza la llave (el link no cambia).
// - Si no existe, crea una llave nueva y la guarda ahí.
import { webcrypto as crypto } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [optDir, siteDir, keyFile] = process.argv.slice(2);
if (!optDir || !siteDir || !keyFile) {
  console.error('Uso: node cifrar.mjs <carpeta-optimizada> <carpeta-sitio> <archivo-llave>');
  process.exit(1);
}

const CHUNK = 15 * 1024 * 1024; // partes de 15 MB (Cloudflare Pages acepta hasta 25 MB por archivo)
const b64u = (buf) => Buffer.from(buf).toString('base64url');

let rawKey;
if (fs.existsSync(keyFile)) {
  rawKey = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'base64url');
} else {
  rawKey = Buffer.from(crypto.getRandomValues(new Uint8Array(32)));
  fs.writeFileSync(keyFile, b64u(rawKey) + '\n', { mode: 0o600 });
}
const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt']);

const dataDir = path.join(siteDir, 'data');
fs.rmSync(dataDir, { recursive: true, force: true });
fs.mkdirSync(dataDir, { recursive: true });

const randomName = () => b64u(crypto.getRandomValues(new Uint8Array(12)));

async function encryptBytes(bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv, 0);
  out.set(ct, 12);
  return out;
}

const MIME = { '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };
let totalBytes = 0;

async function encryptFile(file) {
  const bytes = fs.readFileSync(path.join(optDir, file));
  const name = randomName();
  const n = Math.max(1, Math.ceil(bytes.length / CHUNK));
  for (let i = 0; i < n; i++) {
    const enc = await encryptBytes(bytes.subarray(i * CHUNK, (i + 1) * CHUNK));
    fs.writeFileSync(path.join(dataDir, `${name}-${i}.bin`), enc);
    totalBytes += enc.length;
  }
  return { f: name, n, m: MIME[path.extname(file)] };
}

const config = JSON.parse(fs.readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
const items = JSON.parse(fs.readFileSync(path.join(optDir, 'items.json'), 'utf8'));
const out = [];
for (const it of items) {
  const e = { type: it.type, date: it.date || null, w: it.w, h: it.h };
  e.thumb = await encryptFile(it.thumb);
  if (it.full) e.full = await encryptFile(it.full);
  if (it.live) e.live = await encryptFile(it.live);
  if (it.video) e.video = await encryptFile(it.video);
  if (it.poster) e.poster = await encryptFile(it.poster);
  if (it.dur) e.dur = it.dur;
  out.push(e);
  process.stdout.write('.');
}
// Mezcla el orden para que el manifiesto no revele el orden original de los archivos
for (let i = out.length - 1; i > 0; i--) {
  const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
  [out[i], out[j]] = [out[j], out[i]];
}
const manifest = { v: 1, ...config, items: out };
const enc = await encryptBytes(new TextEncoder().encode(JSON.stringify(manifest)));
fs.writeFileSync(path.join(siteDir, 'm.bin'), enc); // fuera de /data para que no quede en caché permanente

console.log(`\n${out.length} recuerdos cifrados, ${(totalBytes / 1048576).toFixed(1)} MB`);
console.log('Fragmento del link: #' + b64u(rawKey));
