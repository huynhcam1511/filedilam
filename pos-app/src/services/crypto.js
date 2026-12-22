const ENC_PREFIX = 'ZKP1:';

async function deriveKey(pin, saltBytes) {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(String(pin)),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 60000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedValue(val) {
  return typeof val === 'string' && val.startsWith(ENC_PREFIX);
}

export async function encryptText(plainText, pin) {
  if (!pin || !plainText) return plainText;
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(pin, salt);
  const encoded = new TextEncoder().encode(String(plainText));
  const cipher = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  const combined = new Uint8Array(salt.length + iv.length + cipher.byteLength);
  combined.set(salt, 0);
  combined.set(iv, salt.length);
  combined.set(new Uint8Array(cipher), salt.length + iv.length);

  let bin = '';
  combined.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return ENC_PREFIX + btoa(bin);
}

export async function decryptText(cipherText, pin) {
  if (!isEncryptedValue(cipherText)) return cipherText;
  if (!pin) return '[Đã mã hóa — Nhập PIN để xem]';
  try {
    const raw = atob(cipherText.slice(ENC_PREFIX.length));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    const salt = bytes.slice(0, 16);
    const iv = bytes.slice(16, 28);
    const data = bytes.slice(28);
    const key = await deriveKey(pin, salt);
    const plain = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
    return new TextDecoder().decode(plain);
  } catch {
    return '[Sai mã PIN giải mã]';
  }
}
