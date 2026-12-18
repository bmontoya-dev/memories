// Actualiza solo los textos (nombres, citas) dentro del índice cifrado sitio/m.bin,
// sin volver a cifrar las fotos. Uso: node actualizar-textos.mjs <carpeta-sitio> <archivo-llave>
import { webcrypto as crypto } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [siteDir, keyFile] = process.argv.slice(2);
if (!siteDir || !keyFile) {
  console.error('Uso: node actualizar-textos.mjs <carpeta-sitio> <archivo-llave>');
  process.exit(1);
}
const raw = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'base64url');
const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
const file = path.join(siteDir, 'm.bin');
const buf = fs.readFileSync(file);
const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, key, buf.subarray(12));
const manifest = JSON.parse(new TextDecoder().decode(plain));

const config = JSON.parse(fs.readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
delete config.items;
const updated = { ...manifest, ...config, items: manifest.items };

const iv = crypto.getRandomValues(new Uint8Array(12));
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(updated))));
fs.writeFileSync(file, Buffer.concat([Buffer.from(iv), Buffer.from(ct)]));
console.log('Textos actualizados en', file);
