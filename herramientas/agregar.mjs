// Agrega fotos y videos NUEVOS a la página sin volver a cifrar los que ya están.
// Uso: node agregar.mjs <carpeta-optimizada> <carpeta-sitio> <archivo-llave>
// La carpeta optimizada es la que produce procesar.py. Los recuerdos que ya están en la
// página (según la lista cifrada dentro de m.bin) se saltan, así que no se duplican.
import { webcrypto as crypto } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [optDir, siteDir, keyFile, previosFile] = process.argv.slice(2);
if (!optDir || !siteDir || !keyFile) {
  console.error('Uso: node agregar.mjs <carpeta-optimizada> <carpeta-sitio> <archivo-llave>');
  process.exit(1);
}
const CHUNK = 15 * 1024 * 1024;
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const raw = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'base64url');
const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
const dataDir = path.join(siteDir, 'data');
fs.mkdirSync(dataDir, { recursive: true });

async function encryptBytes(bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  return Buffer.concat([Buffer.from(iv), Buffer.from(ct)]);
}
const MIME = { '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };
let bytesNuevos = 0;
async function encryptFile(file) {
  const bytes = fs.readFileSync(path.join(optDir, file));
  const name = b64u(crypto.getRandomValues(new Uint8Array(12)));
  const n = Math.max(1, Math.ceil(bytes.length / CHUNK));
  for (let i = 0; i < n; i++) {
    const enc = await encryptBytes(bytes.subarray(i * CHUNK, (i + 1) * CHUNK));
    fs.writeFileSync(path.join(dataDir, `${name}-${i}.bin`), enc);
    bytesNuevos += enc.length;
  }
  return { f: name, n, m: MIME[path.extname(file)] };
}

// Leer el índice actual
const mFile = path.join(siteDir, 'm.bin');
const buf = fs.readFileSync(mFile);
const manifest = JSON.parse(new TextDecoder().decode(
  await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, key, buf.subarray(12))));
const incluidos = new Set(manifest.src || []);
if (previosFile) for (const it of JSON.parse(fs.readFileSync(previosFile, 'utf8'))) incluidos.add(it.key);

const items = JSON.parse(fs.readFileSync(path.join(optDir, 'items.json'), 'utf8'));
let agregados = 0;
for (const it of items) {
  if (incluidos.has(it.key)) continue;
  const e = { type: it.type, date: it.date || null, w: it.w, h: it.h };
  e.thumb = await encryptFile(it.thumb);
  if (it.full) e.full = await encryptFile(it.full);
  if (it.live) e.live = await encryptFile(it.live);
  if (it.video) e.video = await encryptFile(it.video);
  if (it.poster) e.poster = await encryptFile(it.poster);
  if (it.dur) e.dur = it.dur;
  // insertar en una posición aleatoria para no revelar el orden de llegada
  const pos = crypto.getRandomValues(new Uint32Array(1))[0] % (manifest.items.length + 1);
  manifest.items.splice(pos, 0, e);
  incluidos.add(it.key);
  agregados++;
}
manifest.src = [...incluidos];
fs.writeFileSync(mFile, await encryptBytes(new TextEncoder().encode(JSON.stringify(manifest))));
console.log(`${agregados} recuerdos nuevos (${(bytesNuevos / 1048576).toFixed(1)} MB). Total: ${manifest.items.length}`);
