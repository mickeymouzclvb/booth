// =============================================
// BOOTH - CRYPTO.JS
// Real End-to-End Encryption (Web Crypto API)
// AES-256-GCM with PBKDF2-SHA256 (150,000 rounds)
// =============================================

const MAGIC = new TextEncoder().encode('BENC1'); // 5 bytes
const SALT_LEN = 16;
const IV_LEN = 12;
const ITERATIONS = 150000;

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toUint8(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  throw new Error('Expected Uint8Array or ArrayBuffer.');
}

async function deriveKey(passphrase, salt, usages) {
  const secret = String(passphrase || '');
  if (!secret) {
    throw new Error('Encryption passphrase is required.');
  }
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: ITERATIONS,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

export function isEncryptedBuffer(input) {
  const bytes = toUint8(input);
  if (bytes.length < MAGIC.length + SALT_LEN + IV_LEN + 16) return false;
  for (let i = 0; i < MAGIC.length; i++) {
    if (bytes[i] !== MAGIC[i]) return false;
  }
  return true;
}

export async function encryptBytes(plainBytes, passphrase) {
  const data = toUint8(plainBytes);
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LEN));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const key = await deriveKey(passphrase, salt, ['encrypt']);

  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data)
  );

  const out = new Uint8Array(MAGIC.length + SALT_LEN + IV_LEN + ct.length);
  out.set(MAGIC, 0);
  out.set(salt, MAGIC.length);
  out.set(iv, MAGIC.length + SALT_LEN);
  out.set(ct, MAGIC.length + SALT_LEN + IV_LEN);
  return out;
}

export async function decryptBytes(cipherBuffer, passphrase) {
  const bytes = toUint8(cipherBuffer);
  if (!isEncryptedBuffer(bytes)) {
    throw new Error('Data is not encrypted with BOOTH AES-256-GCM format.');
  }

  const saltStart = MAGIC.length;
  const ivStart = saltStart + SALT_LEN;
  const ctStart = ivStart + IV_LEN;

  const salt = bytes.subarray(saltStart, ivStart);
  const iv = bytes.subarray(ivStart, ctStart);
  const ct = bytes.subarray(ctStart);

  const key = await deriveKey(passphrase, salt, ['decrypt']);

  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ct
    );
    return new Uint8Array(plain);
  } catch {
    throw new Error('Wrong decryption passphrase.');
  }
}

export async function encryptBlob(blob, passphrase) {
  const buf = await blob.arrayBuffer();
  const enc = await encryptBytes(buf, passphrase);
  return new Blob([enc], { type: 'application/octet-stream' });
}

export async function decryptToBlob(cipherBuffer, passphrase, mime = 'image/jpeg') {
  const plain = await decryptBytes(cipherBuffer, passphrase);
  return new Blob([plain], { type: mime });
}

export async function encryptText(text, passphrase) {
  const plain = new TextEncoder().encode(String(text ?? ''));
  const enc = await encryptBytes(plain, passphrase);
  return 'enc:' + bytesToBase64(enc);
}

export async function decryptText(encoded, passphrase) {
  if (typeof encoded !== 'string') return '';
  if (!encoded.startsWith('enc:')) return encoded;
  const raw = base64ToBytes(encoded.slice(4));
  const plain = await decryptBytes(raw, passphrase);
  return new TextDecoder().decode(plain);
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(String(text ?? ''))
  );
  return [...new Uint8Array(buf)]
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}
