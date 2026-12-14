// Pairing code, ntfy topic and AES-GCM encryption. The Android worker (SyncCrypto.kt) does exactly the same.
export const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
export const SALT = '71-sync-v1';
export const ITER = 150000;
export const PREFIX = '71.';

export function genCode(): string {
  const r = crypto.getRandomValues(new Uint8Array(12));
  const c = [...r].map((b) => ALPHABET[b & 31]).join('');
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`;
}
/** Accepts any spacing / dashes / lowercase. Returns XXXX-XXXX-XXXX or null. */
export function normalizeCode(input: string): string | null {
  const c = String(input).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/0/g, 'O').replace(/1/g, 'I');
  if (c.length !== 12 || [...c].some((ch) => !ALPHABET.includes(ch))) return null;
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`;
}

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
function b64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const u = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

/** topic = first 32 hex chars of SHA-256(code) */
export async function topicOf(code: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(code))).slice(0, 32);
}

const keyCache = new Map<string, Promise<CryptoKey>>();
export function keyOf(code: string): Promise<CryptoKey> {
  let k = keyCache.get(code);
  if (!k) {
    k = crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey']).then((base) =>
      crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode(SALT), iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));
    keyCache.set(code, k);
  }
  return k;
}

/** "71." + base64(iv[12] || ciphertext || tag[16]) */
export async function seal(code: string, obj: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(code), enc.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return PREFIX + b64(out);
}
export async function open<T = unknown>(code: string, msg: string): Promise<T | null> {
  if (typeof msg !== 'string' || !msg.startsWith(PREFIX)) return null;
  try {
    const raw = unb64(msg.slice(PREFIX.length));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, await keyOf(code), raw.subarray(12));
    return JSON.parse(new TextDecoder().decode(pt)) as T;
  } catch {
    return null;
  }
}
