import { createCipheriv, createDecipheriv, createHmac, createHash, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

const key = createHash("sha256").update(env.SESSION_SECRET).digest();

export function hashIdentifier(value: string) {
  return createHmac("sha256", env.USER_ID_PEPPER).update(value.toLowerCase()).digest("hex");
}

export function encryptJson(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted].map((part) => part.toString("base64url")).join(".");
}

export function decryptJson<T>(ciphertext: string): T {
  const [ivValue, tagValue, dataValue] = ciphertext.split(".");
  if (!ivValue || !tagValue || !dataValue) throw new Error("Malformed encrypted payload");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(dataValue, "base64url")),
    decipher.final(),
  ]);
  return JSON.parse(plain.toString("utf8")) as T;
}
