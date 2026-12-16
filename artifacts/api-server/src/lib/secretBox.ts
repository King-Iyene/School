import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * AES-256-GCM encryption for school-supplied gateway secret keys.
 * The key comes ONLY from GATEWAY_ENCRYPTION_KEY (any long random string) so
 * rotating Supabase keys or migrating projects never makes stored secrets
 * unreadable. Without it, saving credentials is refused.
 */
function key(): Buffer | null {
  const raw = process.env.GATEWAY_ENCRYPTION_KEY;
  if (!raw || raw.length < 16) return null;
  return createHash("sha256").update(raw).digest();
}

export const encryptionConfigured = () => key() !== null;

export function encryptJson(value: unknown): string {
  const k = key();
  if (!k) throw new Error("GATEWAY_ENCRYPTION_KEY is not configured");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64")}.${cipher.getAuthTag().toString("base64")}.${enc.toString("base64")}`;
}

export function decryptJson<T = any>(payload: string): T {
  const k = key();
  if (!k) throw new Error("GATEWAY_ENCRYPTION_KEY is not configured");
  const [v, iv, tag, data] = payload.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Unrecognised secret format");
  const decipher = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const dec = Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]);
  return JSON.parse(dec.toString("utf8")) as T;
}
