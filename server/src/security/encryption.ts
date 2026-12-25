import crypto from 'node:crypto';

const ALGO = 'aes-256-gcm';

function deriveKey(rawSecret: string): Buffer {
  return crypto.createHash('sha256').update(rawSecret, 'utf8').digest();
}

export function encryptSecret(plaintext: string, masterKey: string): string {
  if (!masterKey || masterKey.length < 16) {
    throw new Error('ENCRYPTION_KEY must be at least 16 characters.');
  }
  const key = deriveKey(masterKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptSecret(payload: string, masterKey: string): string {
  const parts = payload.split('.');
  if (parts.length !== 3) throw new Error('Invalid encrypted secret format.');
  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKey(masterKey);
  const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
}

export function redactSecret(secret: string | undefined | null): string {
  if (!secret) return '(not set)';
  if (secret.length <= 6) return '******';
  return `${secret.slice(0, 3)}••••${secret.slice(-2)}`;
}
