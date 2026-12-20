/**
 * LK Manage — Cryptographic Utilities (Real Web Crypto API)
 * - SHA-256 checksums for backup/transfer verification
 * - PBKDF2-SHA256 salted hashing for custom PIN / optional password
 * - AES-256-GCM authenticated encryption for optional encrypted backups
 */

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltHex(bytesLength = 16): string {
  const arr = new Uint8Array(bytesLength);
  crypto.getRandomValues(arr);
  return toHex(arr.buffer);
}

export function isWeakPin(pin: string): { weak: boolean; reason?: string } {
  const cleaned = pin.trim();
  if (!/^\d{4,8}$/.test(cleaned)) {
    return { weak: true, reason: 'Le PIN doit contenir entre 4 et 8 chiffres.' };
  }
  if (cleaned === '0000' || cleaned === '1234' || cleaned === '1111' || cleaned === '123456') {
    return { weak: true, reason: 'Ce PIN est trop prévisible (ex. 0000 ou 1234 est interdit).' };
  }
  if (/^(\d)\1+$/.test(cleaned)) {
    return { weak: true, reason: 'Évitez un PIN composé du même chiffre répété.' };
  }
  return { weak: false };
}

export async function sha256Hex(content: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', TEXT_ENCODER.encode(content));
  return toHex(hash);
}

export async function hashSecretPBKDF2(secret: string, saltHex: string, iterations = 120000): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    TEXT_ENCODER.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: TEXT_ENCODER.encode(saltHex),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toHex(derived);
}

export async function verifySecretPBKDF2(secret: string, saltHex: string, expectedHashHex: string): Promise<boolean> {
  const candidate = await hashSecretPBKDF2(secret, saltHex);
  if (candidate.length !== expectedHashHex.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ expectedHashHex.charCodeAt(i);
  }
  return diff === 0;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    TEXT_ENCODER.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptPayloadAESGCM(plainText: string, passphrase: string): Promise<{
  cipherBase64: string;
  ivBase64: string;
  saltBase64: string;
}> {
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);
  const key = await deriveAesKey(passphrase, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    TEXT_ENCODER.encode(plainText)
  );
  return {
    cipherBase64: toBase64(new Uint8Array(cipher)),
    ivBase64: toBase64(iv),
    saltBase64: toBase64(salt),
  };
}

export async function decryptPayloadAESGCM(
  encrypted: { cipherBase64: string; ivBase64: string; saltBase64: string },
  passphrase: string
): Promise<string> {
  const salt = fromBase64(encrypted.saltBase64);
  const iv = fromBase64(encrypted.ivBase64);
  const cipher = fromBase64(encrypted.cipherBase64);
  const key = await deriveAesKey(passphrase, salt);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    cipher as BufferSource
  );
  return TEXT_DECODER.decode(plain);
}
