import * as oidc from "openid-client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { compileRecipe, composeCode, MINUTE_MS, renderFrame } from "@/lib/variable-login";
import { loadConfig } from "../config";
import { migrate, openEmbedded, openPostgres, type Db } from "../db";
import { checkLeakedPasswords } from "../breach";
import { metadata } from "../oidc";
import { handle } from "../router";
import { SoftPasskey } from "./soft-passkey";

const ORIGIN = "https://uvas.test";
const config = loadConfig({ NODE_ENV: "production", UVAS_ORIGIN: ORIGIN, UVAS_PEPPER: "p".repeat(40), UVAS_TRUST_PROXY: "1" });
const SECRET = "mango-tree-river";
const LEAKED = "correct-horse-battery";
const PATTERN = { dsl: "FIRST_CHAR(DAY) + USER_CONSTANT + REVERSE(TIME) + DATE", joinSeparator: "", timezone: "Asia/Kolkata" };

let db: Db;
let now = new Date("2026-12-01T11:00:20Z");
const wait = (minutes: number) => (now = new Date(now.getTime() + minutes * MINUTE_MS));

function codeNow(secret = SECRET, pattern = PATTERN): string {
  const compiled = compileRecipe(pattern);
  if (!compiled.ok) throw new Error(compiled.error);
  return composeCode(renderFrame(compiled.recipe, now)!, secret);
}

interface Reply {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

/** One browser: keeps its own cookies. */
class Browser {
  cookies = new Map<string, string>();
  constructor(readonly ip = `10.0.0.${Math.floor(Math.random() * 1e9)}`) {}

  async call(method: string, route: string, body?: unknown, origin: string | null = ORIGIN): Promise<Reply> {
    const headers = new Headers({ "x-forwarded-for": this.ip, cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") });
    if (origin) headers.set("origin", origin);
    const response = await handle(
      new Request(`${ORIGIN}/api/v1/${route}`, { method, headers, body: method === "POST" ? JSON.stringify(body ?? {}) : undefined }),
      route,
      { db, config, now: () => now, checkBreach: async (secret) => (secret === LEAKED ? 4242 : 0) }
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
      if (value) this.cookies.set(name!, value);
      else this.cookies.delete(name!);
    }
    return { status: response.status, body: await response.json() };
  }
  post(route: string, body?: unknown, origin?: string | null) {
    return this.call("POST", route, body, origin);
  }
}

let counter = 0;
async function newUser() {
  const username = `user${++counter}`;
  const browser = new Browser();
  const reply = await browser.post("signup", { username, displayName: "Test", ...PATTERN, secret: SECRET, code: codeNow() });
  expect(reply).toMatchObject({ status: 200, body: { status: "signed_in" } });
  return { username, browser };
}
async function newUserWithPasskey() {
  const user = await newUser();
  const passkey = new SoftPasskey(ORIGIN, "uvas.test");
  const options = await user.browser.post("passkeys/options");
  const added = await user.browser.post("passkeys", { name: "Phone", response: passkey.register(options.body) });
  expect(added.status).toBe(200);
  return { ...user, passkey, recoveryCodes: added.body.recoveryCodes as string[] };
}
const errorOf = (reply: Reply) => reply.body.error?.code;

const targets: [string, () => Promise<Db>][] = [["embedded PostgreSQL", () => openEmbedded()]];
if (process.env.TEST_DATABASE_URL) targets.push(["PostgreSQL server", () => openPostgres(process.env.TEST_DATABASE_URL!)]);

describe.each(targets)("auth API on %s", (_name, open) => {
  beforeAll(async () => {
    db = await open();
    expect(await migrate(db)).toHaveLength(3);
    expect(await migrate(db)).toHaveLength(0);
  });
  afterAll(() => db.close());
  beforeEach(() => void wait(30));

  describe("variable password", () => {
    it("signs in with the code for this minute, but not with an old one", async () => {
      const { username } = await newUser();
      const old = codeNow();
      wait(5);
      expect(errorOf(await new Browser().post("login", { username, code: old }))).toBe("wrong_credentials");
      const browser = new Browser();
      expect((await browser.post("login", { username, code: codeNow() })).body.status).toBe("signed_in");
      expect((await browser.call("GET", "account")).body.profile.username).toBe(username);
    });

    it("needs both halves: the secret alone or a wrong secret is refused", async () => {
      const { username } = await newUser();
      wait(5);
      for (const code of [SECRET, codeNow("mango-tree-rivet")]) {
        expect(errorOf(await new Browser().post("login", { username, code }))).toBe("wrong_credentials");
      }
    });

    it("accepts each code once, even when two requests race", async () => {
      const { username } = await newUser();
      wait(5);
      const code = codeNow();
      const replies = await Promise.all([1, 2, 3].map(() => new Browser().post("login", { username, code })));
      expect(replies.map((r) => r.status).sort()).toEqual([200, 401, 401]);
      expect(replies.filter((r) => r.status === 401).map(errorOf)).toEqual(["code_used", "code_used"]);
    });

    it("gives the same answer for an unknown user", async () => {
      const { username } = await newUser();
      const known = await new Browser().post("login", { username, code: "nonsense-code" });
      const unknown = await new Browser().post("login", { username: "nobody-here", code: "nonsense-code" });
      expect(unknown).toEqual(known);
    });

    it("stops guessing after 5 tries, also in parallel, then recovers", async () => {
      const { username } = await newUser();
      wait(5);
      const guesses = await Promise.all(Array.from({ length: 12 }, () => new Browser().post("login", { username, code: codeNow("wrong-tree-river") })));
      expect(guesses.filter((r) => r.status === 401)).toHaveLength(5);
      expect(guesses.filter((r) => r.status === 429)).toHaveLength(7);
      expect((await new Browser().post("login", { username, code: codeNow() })).status).toBe(429);
      wait(11);
      expect((await new Browser().post("login", { username, code: codeNow() })).status).toBe(200);
    });

    it("never stores the secret, the code or a session token", async () => {
      const { username, browser } = await newUser();
      wait(5);
      const code = codeNow();
      await new Browser().post("login", { username, code });
      const tables = await db.query<{ name: string }>("select table_name as name from information_schema.tables where table_schema = 'public'");
      let dump = "";
      for (const { name } of tables) dump += JSON.stringify(await db.query(`select * from public."${name}"`));
      expect(dump).toContain(username);
      for (const value of [SECRET, code, ...browser.cookies.values()]) expect(dump).not.toContain(value);
    });

    it("refuses weak set-ups at sign-up", async () => {
      const attempt = (change: object) => new Browser().post("signup", { username: "weak", displayName: "W", ...PATTERN, secret: SECRET, code: codeNow(), ...change });
      expect(errorOf(await attempt({ dsl: "USER_CONSTANT + DATE" }))).toBe("bad_pattern");
      expect(errorOf(await attempt({ secret: "short" }))).toBe("weak_secret");
      expect(errorOf(await attempt({ code: SECRET }))).toBe("practice_failed");
      expect(errorOf(await attempt({ username: "no spaces" }))).toBe("invalid_input");
      const refused = async (secret: string) => errorOf(await attempt({ secret, code: codeNow(secret) }));
      expect(await refused("mango-tree-1234".slice(0, 14))).toBe("weak_secret");
      expect(await refused("my-WEAK-passphrase")).toBe("weak_secret");
      expect(await refused(LEAKED)).toBe("leaked_secret");
      const { username } = await newUser();
      expect(errorOf(await attempt({ username: username.toUpperCase() }))).toBe("username_taken");
    });
  });

  describe("passkeys", () => {
    it("asks for the passkey after the variable password", async () => {
      const { username, passkey } = await newUserWithPasskey();
      wait(5);
      const browser = new Browser();
      expect((await browser.post("login", { username, code: codeNow() })).body.status).toBe("passkey_required");
      expect((await browser.call("GET", "account")).status).toBe(401);
      const options = await browser.post("login/second-factor/options");
      expect((await browser.post("login/second-factor", { response: passkey.sign(options.body) })).status).toBe(200);
      expect((await browser.call("GET", "account")).body.mode).toBe("hybrid");
    });

    it("a stolen variable password is useless without the passkey", async () => {
      const { username } = await newUserWithPasskey();
      wait(5);
      const thief = new Browser();
      await thief.post("login", { username, code: codeNow() });
      const options = await thief.post("login/second-factor/options");
      const thiefsOwn = new SoftPasskey(ORIGIN, "uvas.test");
      expect(errorOf(await thief.post("login/second-factor", { response: thiefsOwn.sign(options.body) }))).toBe("passkey_rejected");
      expect((await thief.call("GET", "account")).status).toBe(401);
    });

    it("signs in with only a passkey", async () => {
      const { passkey } = await newUserWithPasskey();
      const browser = new Browser();
      const options = await browser.post("login/passkey/options");
      expect(options.body.allowCredentials).toEqual([]);
      expect((await browser.post("login/passkey", { response: passkey.sign(options.body) })).status).toBe(200);
      expect((await browser.call("GET", "account")).body.mode).toBe("automatic");
    });

    it("rejects phishing sites, replays, expired requests and missing user verification", async () => {
      const { passkey } = await newUserWithPasskey();
      const browser = new Browser();
      const start = async () => (await browser.post("login/passkey/options")).body;
      const finish = async (response: unknown) => errorOf(await browser.post("login/passkey", { response }));

      expect(await finish(passkey.sign(await start(), { origin: "https://uvas-login.test" }))).toBe("passkey_rejected");
      expect(await finish(passkey.sign(await start(), { userVerified: false }))).toBe("passkey_rejected");

      const signed = passkey.sign(await start());
      expect(await finish(signed)).toBeUndefined();
      expect(await finish(signed)).toBe("challenge_expired");

      const stale = await start();
      wait(6);
      expect(await finish(passkey.sign(stale))).toBe("challenge_expired");
    });

    it("cannot use a challenge from one step in another", async () => {
      const { browser, passkey } = await newUserWithPasskey();
      const confirm = await browser.post("confirm/options");
      expect(errorOf(await new Browser().post("login/passkey", { response: passkey.sign(confirm.body) }))).toBe("challenge_expired");
    });

    it("flags a signature counter that goes backwards", async () => {
      const { passkey, browser } = await newUserWithPasskey();
      const login = async (counter: number) => {
        const other = new Browser();
        const options = await other.post("login/passkey/options");
        return errorOf(await other.post("login/passkey", { response: passkey.sign(options.body, { counter }) }));
      };
      expect(await login(9)).toBeUndefined();
      wait(1);
      expect(await login(4)).toBe("passkey_rejected");
      const { events } = (await browser.call("GET", "account")).body;
      expect(events[0]).toMatchObject({ event: "passkey.possible_clone", severity: "critical" });
    });

    it("ends older sessions when the first passkey is added", async () => {
      const { username, browser } = await newUser();
      wait(3);
      const old = new Browser();
      await old.post("login", { username, code: codeNow() });
      const passkey = new SoftPasskey(ORIGIN, "uvas.test");
      const options = await browser.post("passkeys/options");
      await browser.post("passkeys", { name: "Laptop", response: passkey.register(options.body) });
      expect((await old.call("GET", "account")).status).toBe(401);
      expect((await browser.call("GET", "account")).status).toBe(200);
    });

    it("stops working as soon as it is removed", async () => {
      const { browser, passkey } = await newUserWithPasskey();
      const { devices } = (await browser.call("GET", "account")).body;
      expect((await browser.post("passkeys/revoke", { id: devices[0].id })).status).toBe(200);
      const other = new Browser();
      const options = await other.post("login/passkey/options");
      expect(errorOf(await other.post("login/passkey", { response: passkey.sign(options.body) }))).toBe("passkey_rejected");
    });
  });

  describe("recovery codes", () => {
    it("replace a lost passkey once, and only after the variable password", async () => {
      const { username, recoveryCodes } = await newUserWithPasskey();
      expect(new Set(recoveryCodes).size).toBe(10);
      expect(errorOf(await new Browser().post("login/recovery", { code: recoveryCodes[0] }))).toBe("start_again");

      const enter = async (code: string) => {
        wait(2);
        const browser = new Browser();
        await browser.post("login", { username, code: codeNow() });
        const reply = await browser.post("login/recovery", { code });
        return { reply, browser };
      };
      const first = await enter(recoveryCodes[0]!.toLowerCase().replaceAll("-", " "));
      expect(first.reply.status).toBe(200);
      expect((await first.browser.call("GET", "account")).body).toMatchObject({ mode: "recovery", recoveryCodesLeft: 9 });
      expect(errorOf((await enter(recoveryCodes[0]!)).reply)).toBe("wrong_code");
    });
  });

  describe("session protection", () => {
    it("asks for fresh proof before security changes", async () => {
      const { browser, passkey } = await newUserWithPasskey();
      wait(11);
      const next = { ...PATTERN, dsl: "USER_CONSTANT + ADD(TIME, 111) + DATE" };
      const change = () => browser.post("pattern", { ...next, secret: "quiet-stone-lamp", code: codeNow("quiet-stone-lamp", next) });
      expect(errorOf(await change())).toBe("confirm_identity");
      expect(errorOf(await browser.post("recovery-codes"))).toBe("confirm_identity");
      expect(errorOf(await browser.post("confirm/code", { code: codeNow() }))).toBe("use_passkey");
      const options = await browser.post("confirm/options");
      expect((await browser.post("confirm/passkey", { response: passkey.sign(options.body) })).status).toBe(200);
      expect((await change()).status).toBe(200);
    });

    it("replaces the old pattern completely", async () => {
      const { username, browser } = await newUser();
      const next = { ...PATTERN, dsl: "USER_CONSTANT + TIME + DATE" };
      expect((await browser.post("pattern", { ...next, secret: "quiet-stone-lamp", code: codeNow("quiet-stone-lamp", next) })).status).toBe(200);
      wait(5);
      expect((await new Browser().post("login", { username, code: codeNow() })).status).toBe(401);
      expect((await new Browser().post("login", { username, code: codeNow("quiet-stone-lamp", next) })).status).toBe(200);
    });

    it("blocks requests from other sites and from no site", async () => {
      const { browser } = await newUser();
      for (const origin of ["https://evil.test", null]) {
        expect(errorOf(await browser.post("logout", {}, origin))).toBe("bad_origin");
      }
      expect((await browser.call("GET", "account")).status).toBe(200);
    });

    it("cannot touch another user's passkeys or sessions", async () => {
      const victim = await newUserWithPasskey();
      const { devices, sessions } = (await victim.browser.call("GET", "account")).body;
      const { browser } = await newUser();
      expect((await browser.post("passkeys/revoke", { id: devices[0].id })).status).toBe(404);
      expect((await browser.post("passkeys/rename", { id: devices[0].id, name: "x" })).status).toBe(404);
      expect((await browser.post("sessions/revoke", { id: sessions[0].id })).status).toBe(404);
      expect((await victim.browser.call("GET", "account")).status).toBe(200);
    });

    it("signs out, and expires after 12 hours", async () => {
      const a = await newUser();
      const token = new Map(a.browser.cookies);
      await a.browser.post("logout");
      a.browser.cookies = token;
      expect((await a.browser.call("GET", "account")).status).toBe(401);
      const b = await newUser();
      wait(12 * 60 + 1);
      expect((await b.browser.call("GET", "account")).status).toBe(401);
    });

    it("exports the user's data without secrets", async () => {
      const { username, browser } = await newUser();
      const { body } = await browser.post("account/export");
      expect(body.profile.username).toBe(username);
      expect(body.events.length).toBeGreaterThan(0);
      expect(JSON.stringify(body)).not.toMatch(/scrypt|hash/i);
    });

    it("deletes the account and keeps only an anonymous log", async () => {
      const { username, browser } = await newUserWithPasskey();
      const [{ id }] = (await db.query<{ id: string }>("select id from profiles where username = $1", [username])) as [{ id: string }];
      expect(errorOf(await browser.post("account/delete", { username: "someone-else" }))).toBe("wrong_username");
      expect((await browser.post("account/delete", { username })).status).toBe(200);
      const tables = await db.query<{ name: string }>("select table_name as name from information_schema.tables where table_schema = 'public'");
      for (const { name } of tables) {
        const dump = JSON.stringify(await db.query(`select * from public."${name}"`));
        expect(dump).not.toContain(id);
        expect(dump).not.toContain(`"${username}"`);
      }
      wait(5);
      expect((await new Browser().post("login", { username, code: codeNow() })).status).toBe(401);
    });

    it("keeps an append-only audit log", async () => {
      await newUser();
      await expect(db.query("delete from audit_logs")).rejects.toThrow("append-only");
      await expect(db.query("update audit_logs set severity = 'info', event_type = 'x'")).rejects.toThrow("append-only");
    });
  });

  describe("sign in with UVAS", () => {
    const REDIRECT = "https://jobs.example/callback";

    /** The other website, using a standard OpenID Connect library. */
    async function relyingParty(owner: Browser, redirect = REDIRECT) {
      const { body } = await owner.post("apps", { name: "Example Jobs", redirectUris: [redirect] });
      const client = new oidc.Configuration(metadata(ORIGIN) as oidc.ServerMetadata, body.clientId, { [oidc.clockTolerance]: 1e10 }, oidc.None());
      client[oidc.customFetch] = (url, init) => {
        const { pathname } = new URL(url);
        return handle(new Request(url, init as RequestInit), pathname.replace("/api/v1/", ""), { db, config, now: () => now });
      };
      const verifier = oidc.randomPKCECodeVerifier();
      const params: Record<string, string> = {
        redirect_uri: redirect,
        scope: "openid profile",
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
        state: oidc.randomState(),
        nonce: oidc.randomNonce(),
      };
      const request = (extra: Record<string, string> = {}) =>
        Object.fromEntries(oidc.buildAuthorizationUrl(client, { ...params, ...extra }).searchParams);
      const redeem = (url: string, change: Partial<oidc.AuthorizationCodeGrantChecks> = {}) =>
        oidc.authorizationCodeGrant(client, new URL(url), {
          pkceCodeVerifier: verifier,
          expectedState: params.state,
          expectedNonce: params.nonce,
          idTokenExpected: true,
          ...change,
        });
      return { client, clientId: body.clientId as string, request, redeem };
    }
    const ask = (browser: Browser, params: object, decision = "ask") => browser.post("oauth/authorize", { params, decision });

    it("works end to end with a standard client library", async () => {
      const { browser, username } = await newUserWithPasskey();
      const app = await relyingParty(browser);
      expect((await ask(browser, app.request())).body).toMatchObject({ status: "consent", app: "Example Jobs", host: "jobs.example" });
      const { url } = (await ask(browser, app.request(), "allow")).body;
      const tokens = await app.redeem(url);
      const claims = tokens.claims()!;
      expect(claims).toMatchObject({ iss: ORIGIN, aud: app.clientId, preferred_username: username, amr: ["pwd"] });
      const info = await oidc.fetchUserInfo(app.client, tokens.access_token, claims.sub);
      expect(info.preferred_username).toBe(username);
      // The second time there is nothing left to ask.
      expect((await ask(browser, app.request())).body.status).toBe("redirect");
    });

    it("publishes only the public half of its signing key", async () => {
      const { body } = await new Browser().call("GET", "oauth/jwks");
      expect(body.keys).toHaveLength(1);
      expect(Object.keys(body.keys[0]).sort()).toEqual(["alg", "crv", "kid", "kty", "use", "x", "y"]);
      expect(JSON.stringify(await db.query("select * from signing_keys"))).not.toContain("PRIVATE KEY");
    });

    it("never sends anyone to an address the app did not register", async () => {
      const { browser } = await newUser();
      const app = await relyingParty(browser);
      for (const redirect_uri of ["https://evil.example/callback", `${REDIRECT}/`, `${REDIRECT}?x=1`, "https://jobs.example.evil.example/callback"]) {
        const reply = await ask(browser, { ...app.request(), redirect_uri }, "allow");
        expect(errorOf(reply)).toBe("bad_redirect");
      }
      expect(errorOf(await ask(browser, { ...app.request(), client_id: "nope" }))).toBe("unknown_app");
    });

    it("cancels access when a code is used twice", async () => {
      const { browser } = await newUser();
      const app = await relyingParty(browser);
      const { url } = (await ask(browser, app.request(), "allow")).body;
      const tokens = await app.redeem(url);
      await expect(app.redeem(url)).rejects.toMatchObject({ error: "invalid_grant" });
      await expect(oidc.fetchUserInfo(app.client, tokens.access_token, tokens.claims()!.sub)).rejects.toThrow();
    });

    it("a stolen code is useless: wrong verifier, wrong app, or too late", async () => {
      const { browser } = await newUser();
      const app = await relyingParty(browser);
      const other = await relyingParty(browser);
      const fresh = async () => (await ask(browser, app.request(), "allow")).body.url as string;
      await expect(app.redeem(await fresh(), { pkceCodeVerifier: oidc.randomPKCECodeVerifier() })).rejects.toMatchObject({ error: "invalid_grant" });
      const code = new URL(await fresh()).searchParams.get("code")!;
      const form = new URLSearchParams({ grant_type: "authorization_code", client_id: other.clientId, redirect_uri: REDIRECT, code, code_verifier: "v".repeat(43) });
      const reply = await handle(new Request(`${ORIGIN}/api/v1/oauth/token`, { method: "POST", body: form }), "oauth/token", { db, config, now: () => now });
      expect(await reply.json()).toMatchObject({ error: "invalid_grant" });
      const late = await fresh();
      wait(2);
      await expect(app.redeem(late)).rejects.toMatchObject({ error: "invalid_grant" });
    });

    it("insists on PKCE, and reports errors back to the app", async () => {
      const { browser } = await newUser();
      const app = await relyingParty(browser);
      const errorFor = async (change: Record<string, string>, who = browser, decision = "allow") =>
        new URL((await ask(who, app.request(change), decision)).body.url).searchParams.get("error");
      expect(await errorFor({ code_challenge_method: "plain" })).toBe("invalid_request");
      expect(await errorFor({ code_challenge: "" })).toBe("invalid_request");
      expect(await errorFor({ response_type: "token" })).toBe("unsupported_response_type");
      expect(await errorFor({ scope: "profile" })).toBe("invalid_scope");
      expect(await errorFor({}, browser, "deny")).toBe("access_denied");
      expect(await errorFor({ prompt: "none" }, new Browser(), "ask")).toBe("login_required");
      expect(await errorFor({ prompt: "none" }, browser, "ask")).toBe("consent_required");
    });

    it("asks for a new sign-in when the app wants a recent one", async () => {
      const { browser } = await newUser();
      const app = await relyingParty(browser);
      wait(5);
      expect((await ask(browser, app.request({ max_age: "60" }))).body.status).toBe("sign_in");
      expect((await ask(browser, app.request({ prompt: "login" }))).body.status).toBe("sign_in");
      expect((await ask(browser, app.request({ max_age: "3600" }))).body.status).toBe("consent");
      expect((await ask(new Browser(), app.request())).body.status).toBe("sign_in");
    });

    it("gives each app a different user id, and stops when disconnected", async () => {
      const { browser } = await newUser();
      const results = [];
      for (const redirect of [REDIRECT, "http://localhost:4000/cb"]) {
        const app = await relyingParty(browser, redirect);
        results.push({ app, tokens: await app.redeem((await ask(browser, app.request(), "allow")).body.url) });
      }
      const [one, two] = results.map((r) => r.tokens.claims()!.sub);
      expect(one).not.toBe(two);

      const { apps } = (await browser.call("GET", "account")).body;
      expect(apps).toHaveLength(2);
      for (const { id } of apps) expect((await browser.post("apps/disconnect", { id })).status).toBe(200);
      const { app, tokens } = results[0]!;
      await expect(oidc.fetchUserInfo(app.client, tokens.access_token, one!)).rejects.toThrow();
      expect((await ask(browser, app.request())).body.status).toBe("consent");
    });

    it("refuses unsafe redirect addresses and other people's apps", async () => {
      const { browser } = await newUser();
      for (const uri of ["http://jobs.example/cb", "javascript:alert(1)", "https://a.example/#x", "https://me:pw@a.example/", "nonsense"]) {
        expect(errorOf(await browser.post("apps", { name: "Bad", redirectUris: [uri] }))).toBe("bad_redirect");
      }
      await relyingParty(browser);
      const { apps } = (await browser.call("GET", "apps")).body;
      const other = (await newUser()).browser;
      expect((await other.post("apps/delete", { id: apps[0].id })).status).toBe(404);
      expect((await browser.post("apps/delete", { id: apps[0].id })).status).toBe(200);
    });
  });
});

describe("leaked-password lookup", () => {
  const real = globalThis.fetch;
  afterEach(() => void (globalThis.fetch = real));

  it("sends only 5 characters of the hash and finds a match", async () => {
    let asked = "";
    // SHA-1 of "password" is 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
    globalThis.fetch = async (url) => {
      asked = String(url);
      return new Response("0018A45C4D1DEF81644B54AB7F969B88D65:3\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824\r\n");
    };
    expect(await checkLeakedPasswords("password")).toBe(9545824);
    expect(asked).toBe("https://api.pwnedpasswords.com/range/5BAA6");
    expect(await checkLeakedPasswords("something-else-entirely")).toBe(0);
  });

  it("does not block sign-up when the service is down", async () => {
    globalThis.fetch = async () => Promise.reject(new Error("offline"));
    expect(await checkLeakedPasswords("password")).toBeNull();
  });
});

describe("configuration", () => {
  it("refuses to start in production without its secrets", () => {
    expect(() => loadConfig({ NODE_ENV: "production" })).toThrow("UVAS_ORIGIN");
    expect(() => loadConfig({ NODE_ENV: "production", UVAS_ORIGIN: ORIGIN })).toThrow("UVAS_PEPPER");
  });
});
