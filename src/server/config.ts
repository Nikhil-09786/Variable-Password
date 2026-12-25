export interface AuthConfig {
  /** Exact browser origin, e.g. https://uvas.example.com */
  origin: string;
  /** WebAuthn relying party id: the origin's host name. */
  rpId: string;
  rpName: string;
  /** Server-side key mixed into hashes. It is never stored in the database. */
  pepper: string;
  secureCookies: boolean;
  /** Only read X-Forwarded-For when a proxy we control sets it. */
  trustProxy: boolean;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): AuthConfig {
  const production = env.NODE_ENV === "production";
  const origin = env.UVAS_ORIGIN ?? (production ? undefined : "http://localhost:3000");
  if (!origin) throw new Error("UVAS_ORIGIN is required in production.");
  const url = new URL(origin);
  const pepper = env.UVAS_PEPPER ?? (production ? undefined : "development-only-pepper-not-for-production");
  if (!pepper || pepper.length < 32) throw new Error("UVAS_PEPPER must be set to at least 32 random characters.");
  return {
    origin: url.origin,
    rpId: url.hostname,
    rpName: "UVAS",
    pepper,
    secureCookies: url.protocol === "https:",
    trustProxy: env.UVAS_TRUST_PROXY === "1",
  };
}
