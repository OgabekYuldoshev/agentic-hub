import { createHash, randomBytes } from "node:crypto";

/** Tells our keys from others, also for scanners of leaked secrets */
const MARK = "ahub_";
const SHOWN = MARK.length + 6;

export const hashOf = (key: string): string => createHash("sha256").update(key).digest("hex");

/** 256 random bits: nothing to guess, so a plain hash is enough to keep it. */
export function createKey(): { key: string; hash: string; prefix: string } {
  const key = MARK + randomBytes(32).toString("base64url");
  return { key, hash: hashOf(key), prefix: key.slice(0, SHOWN) };
}
