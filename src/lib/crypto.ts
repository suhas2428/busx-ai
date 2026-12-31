import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { env } from "./env";

const key = () => Buffer.from(env().DATA_ENCRYPTION_KEY, "base64");

/** AES-256-GCM. Output: v1.iv.tag.ciphertext */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}
export function decrypt(token: string): string {
  const [v, iv, tag, body] = token.split(".");
  if (v !== "v1") throw new Error("Unknown ciphertext version");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"), { authTagLength: 16 });
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
}
export const encryptOpt = (v?: string | null) => (v ? encrypt(v) : null);
export const decryptOpt = (v?: string | null) => (v ? decrypt(v) : null);

export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const hmac = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("hex");
export const token = (bytes = 32) => randomBytes(bytes).toString("base64url");

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const scrypt = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((res, rej) => scryptCb(pw, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await scrypt(pw, salt)).toString("base64url")}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(".");
  return safeEqual((await scrypt(pw, Buffer.from(salt, "base64url"))).toString("base64url"), hash);
}

/** Short, unambiguous when read aloud: no 0/O, 1/I, and so on. */
export function reference(prefix: string, n = 6) {
  const abc = "ACDEFHJKLMNPRTUVWXY34679";
  // 24 letters does not divide 256; reject the tail so every letter is equally likely.
  let out = "";
  while (out.length < n) for (const b of randomBytes(n)) if (b < 240 && out.length < n) out += abc[b % 24];
  return prefix + out;
}
