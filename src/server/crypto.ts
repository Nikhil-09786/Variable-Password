import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 32;

function scryptAsync(input: Buffer, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(input, salt, KEY_LENGTH, options, (error, key) => (error ? reject(error) : resolve(key)))
  );
}

const pepperSecret = (secret: string, pepper: string) => createHmac("sha256", pepper).update(secret).digest();

export async function hashSecret(secret: string, pepper: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pepperSecret(secret, pepper), salt, SCRYPT);
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifySecret(secret: string, stored: string, pepper: string): Promise<boolean> {
  const [scheme, n, r, p, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64url");
  const actual = await scryptAsync(pepperSecret(secret, pepper), Buffer.from(salt, "base64url"), {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: SCRYPT.maxmem,
  });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** 256-bit random token. The database only ever sees hashToken(token). */
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

/** For values with little randomness, such as IP addresses. */
export const keyedHash = (value: string, pepper: string) =>
  createHmac("sha256", pepper).update(value).digest("base64url").slice(0, 32);

const RECOVERY_ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ0123456789"; // 32 symbols, no I, L, O or U

/** 80 random bits, e.g. K7QM-3WZD-9TRA-B5HX */
export function newRecoveryCode(): string {
  const symbols = Array.from(randomBytes(16), (byte) => RECOVERY_ALPHABET[byte & 31]).join("");
  return symbols.match(/.{4}/g)!.join("-");
}
export const normaliseRecoveryCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
