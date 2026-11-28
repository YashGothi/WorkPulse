import crypto from "node:crypto";

const KEY_LEN = 64;

/**
 * Hashes a plaintext password using a random 16-byte salt and scrypt.
 * Format: "<saltHex>:<derivedKeyHex>"
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, KEY_LEN).toString("hex");
  return `${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored "<salt>:<hash>" string
 * using constant-time comparison to prevent timing attacks.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(password, salt, KEY_LEN);
  if (expected.length !== actual.length) return false;

  return crypto.timingSafeEqual(expected, actual);
}
