import { createHash } from "node:crypto";

/** How many times a secret appears in known leaks. Null when the check could not run. */
export type BreachCheck = (secret: string) => Promise<number | null>;

/**
 * Have I Been Pwned "range" lookup. Only the first 5 characters of a SHA-1 hash
 * leave the server; the service answers with every hash that starts that way and
 * we compare here. It never learns the secret or its full hash.
 */
export const checkLeakedPasswords: BreachCheck = async (secret) => {
  const hash = createHash("sha1").update(secret).digest("hex").toUpperCase();
  try {
    const response = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { "add-padding": "true", "user-agent": "UVAS" },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const line = (await response.text()).split("\n").find((entry) => entry.startsWith(hash.slice(5)));
    return line ? Number(line.split(":")[1]) : 0;
  } catch {
    return null;
  }
};
