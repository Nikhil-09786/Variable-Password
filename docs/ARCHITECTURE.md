# Architecture

```text
Browser                               Server (Next.js route handler)            PostgreSQL
-------                               ------------------------------            ----------
Pattern Studio, Simulator  ─┐
Attack Lab                 ─┼─ src/lib/pattern-engine   (shared: same code on both sides)
Sign up, Sign in, Account  ─┘  src/lib/variable-login
        │
        └── /api/v1/* ──────────────► src/server/router.ts ──► accounts, passkeys ──► db.ts
                                                               and sessions
```

## Layers

| Folder | Job |
| --- | --- |
| `src/lib/pattern-engine` | Parses and evaluates pattern rules. Pure functions, no `eval`. |
| `src/lib/variable-login` | Turns a rule into a login recipe: frames, secret extraction, safety checks, attack simulation. |
| `src/server` | Everything that needs trust. `router.ts` is one function, Request in and Response out, so tests call the real API without a web server. |
| `src/components`, `src/app` | Pages. |
| `supabase/migrations` | Schema, applied in order by `src/server/db.ts`. |

## Signing in

```text
username + code ──► limit attempts ──► check code ──► claim frame
                                                          │
                             no passkey ◄─────────────────┴──► has passkey
                                 │                                 │
                              session                    5-minute ticket cookie
                                                                   │
                                                     passkey or recovery code
                                                                   │
                                                                session
```

"Use only a passkey" skips the code: the device proves possession, and its fingerprint, face or PIN check proves the person.

## Signing in to another site

```text
Other site ──► /authorize ──► sign in if needed ──► consent (first time) ──► back with a one-minute code
Other site ──► /api/v1/oauth/token (code + PKCE proof) ──► signed ID token
```

`src/server/oidc.ts` holds the provider. `/demo` is a pretend site that uses only the public endpoints. It shares an address with UVAS for convenience, so it shows the flow and not the isolation between two real sites.

## Decisions

- **A recipe is checked when it is saved.** It must contain the secret exactly once and outside any IF, change every minute, and work on 180 sample dates across a year. A bad rule fails at sign-up and not at 23:59 on 31 December.
- **Two database drivers, one set of SQL.** Development and tests use PostgreSQL compiled to WebAssembly (PGlite). Production uses any PostgreSQL server. The API tests run on both.
- **UVAS is its own identity provider.** Migration 0002 removes the link to Supabase Auth. It also drops 0001 policies that would have let a signed-in client edit its own public key and signature counter.
- **Races are settled by the database.** Used codes, challenges, tickets, recovery codes and attempt counts each change in one atomic statement.
- **Endpoints for other apps ignore cookies.** That is what makes it safe for them to accept requests from any site.
- **Time is an input.** Every operation receives `now`, so tests cover expiry, midnight and daylight saving without waiting.

## Not used yet

`patterns`, `pattern_versions`, `pattern_variables` and `pattern_rules` are for syncing the studio.
