# UVAS: a password that changes every minute

UVAS (Universal Variable Authentication System) is a working login system built on one idea: a password with a **constant part** you remember and a **variable part** you work out from the clock, using a rule you choose.

```
Rule      ADD(DATE, 7) + USER_CONSTANT + ADD(MINUTE, 23) + HOUR
Secret    lamp-river-goat

16:30 on 1 December   ->   8lamp-river-goat5316
16:31 on 1 December   ->   8lamp-river-goat5416
```

A copied password stops working within two minutes. Add a passkey, and even a correct password is not enough to get in.

![Sign-up page with the live password](docs/images/signup.png)

## What works

- **Variable-password login.** The server strips the variable part from what you typed and checks the rest against a slow hash. It never stores the secret.
- **One use per code**, even when two requests arrive at the same moment.
- **Passkeys** (WebAuthn) as a second step or on their own, plus ten one-time recovery codes.
- **Sign in with UVAS.** Other sites can use it like "Sign in with Google". It is an OpenID Connect provider with PKCE, tested with the independent `openid-client` library, and comes with a demo site.
- **Account safety.** Secrets of 15+ characters checked against known leaks, attempt limits, fresh proof before security changes, session control and an append-only security log.
- **Pattern Studio and Simulator.** Build rules by drag and drop or in a small language with IF, AND, OR and NOT. It never runs JavaScript.
- **Attack Lab.** Attacks any pattern and shows how often a thief gets in.
- **How it works.** Every security idea explained with an everyday comparison, and one sign-in to follow step by step.
- **Your data.** Download everything, or delete the account.

## How strong is the variable part?

I built an attacker to find out. It knows when each code was typed and how UVAS works, and gets 5 guesses up to 30 days later. 1,000 simulated thefts per pattern:

| Pattern | Same code, 5 min later | Same code, next day | Thief saw 1 code | Thief saw 2 codes |
| --- | ---: | ---: | ---: | ---: |
| Normal password | 100% | 100% | 100% | 100% |
| Simple: secret + time | 0% | 100% | 96.2% | 99.3% |
| Mixed: weekday letter, reversed time, date | 0% | 0% | 95.6% | 99.3% |
| Even / odd days | 0% | 0% | 29.7% | 38.6% |
| Mental maths | 0% | 0% | 1.1% | 97.0% |

The variable part reliably stops a copied password from being reused. It does **not** stop someone who sees two codes and compares them, even when the pattern hides behind mental maths. A smarter attacker would do better than this one. That result is why passkeys are part of the design. Reproduce it with `npm run attack:sim`, and see the [threat model](docs/THREAT_MODEL.md).

## Run it

Needs Node.js 22 or newer. There is no database to set up: development uses an embedded PostgreSQL.

```bash
npm install
npm run dev        # http://localhost:3000
```

## Test it

```bash
npm test                          # engine, attacks and the full auth API
npm run build && npm run test:e2e # sign up to recovery, in real Chromium
```

To run the API tests on a PostgreSQL server too, set `TEST_DATABASE_URL` to an **empty** database. The browser test needs `npx playwright install chromium` once.

## Deploy it

1. Create a PostgreSQL database (Supabase and Neon have free plans) and run `DATABASE_URL=... npm run db:migrate`.
2. Set `DATABASE_URL`, `UVAS_ORIGIN` and `UVAS_PEPPER` on your host. [`.env.example`](.env.example) explains each one.
3. On Vercel, also set `UVAS_TRUST_PROXY=1` so attempt limits see the visitor's address.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FNikhil-09786%2FVariable-Password&env=DATABASE_URL,UVAS_ORIGIN,UVAS_PEPPER,UVAS_TRUST_PROXY)

`/api/v1/health` answers `{"ok":true}` when the site can reach its database.

## Built with

Next.js 15, React 19, TypeScript, PostgreSQL, SimpleWebAuthn, jose, Tailwind CSS, Vitest and Playwright.

## Limits

This is a student project and has not had an outside security review, so don't protect real accounts with it. Studio patterns are saved in the browser and don't sync yet. There is no email, so losing both the passkey and the recovery codes, or the secret and the passkey, locks the account for good.

[Architecture](docs/ARCHITECTURE.md) · [Threat model](docs/THREAT_MODEL.md)
