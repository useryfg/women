// 客户端加密：空间密钥只在两个设备上存在，服务端只拿到密文。
const enc = new TextEncoder();
const dec = new TextDecoder();

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 无 I/O/0/1，32 个字符
const PBKDF2_ITER = 600000;

export function b64(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function unb64(str) {
  const binary = atob(str);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomCode(length = 8) {
  const random = crypto.getRandomValues(new Uint8Array(length));
  let out = '';
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[random[i] % CODE_ALPHABET.length];
  return out;
}

export function formatCode(code) {
  const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export function normalizeCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function deriveKek(code, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(normalizeCode(code)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITER, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/** 生成空间密钥、邀请码哈希，以及用邀请码包裹后的密钥。 */
export async function createSpaceCredentials(code) {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const kek = await deriveKek(code, salt);
  const wrapped = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kek, secret);
  return {
    secret,
    code,
    codeHash: await sha256Hex(normalizeCode(code)),
    keyWrap: { salt: b64(salt), iv: b64(iv), ct: b64(wrapped) }
  };
}

/** 用邀请码解开空间密钥（加入方 / 换新设备）。 */
export async function unwrapSpaceSecret(code, keyWrap) {
  const kek = await deriveKek(code, unb64(keyWrap.salt));
  const raw = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: unb64(keyWrap.iv) },
    kek,
    unb64(keyWrap.ct)
  );
  if (raw.byteLength !== 32) throw new Error('bad_secret');
  return new Uint8Array(raw);
}

/** 用新的邀请码重新包裹已有空间密钥（换邀请码时使用）。 */
export async function rewrapSpaceSecret(code, secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const kek = await deriveKek(code, salt);
  const wrapped = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kek, secret);
  return {
    codeHash: await sha256Hex(normalizeCode(code)),
    keyWrap: { salt: b64(salt), iv: b64(iv), ct: b64(wrapped) }
  };
}

/** 用空间密钥派生出内容密钥（HKDF），用于所有记录、照片。 */
export async function deriveContentKey(secret) {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('women/v1'), info: enc.encode('content') },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptText(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(value));
  return { iv: b64(iv), ct: b64(ct) };
}

export async function decryptText(key, payload) {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64(payload.iv) },
      key,
      unb64(payload.ct)
    );
    return dec.decode(plain);
  } catch {
    return null;
  }
}

export async function encryptBytes(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  const out = new Uint8Array(12 + ct.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(ct), 12);
  return out;
}

export async function decryptBytes(key, buffer) {
  const bytes = new Uint8Array(buffer);
  const iv = bytes.subarray(0, 12);
  const ct = bytes.subarray(12);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
  return new Uint8Array(plain);
}
