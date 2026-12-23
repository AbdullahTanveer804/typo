import crypto from 'node:crypto';

const PIN_PATTERN = /^\d{4}$/;
const SCRYPT_KEY_LENGTH = 64;

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === 'string' && PIN_PATTERN.test(pin);
}

export function hashPin(pin: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, SCRYPT_KEY_LENGTH).toString('hex');
  return { hash, salt };
}

export function verifyPin(pin: string, salt: string, expectedHash: string): boolean {
  if (!isValidPin(pin) || !salt || !expectedHash) return false;
  try {
    const derived = crypto.scryptSync(pin, salt, SCRYPT_KEY_LENGTH);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyInviteCode(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}
