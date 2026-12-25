# Threat model

What UVAS defends against, how, and where it stops.

## The check

1. Load the user's rule and render its variable parts for the previous, current and next minute. Each result is a prefix and a suffix, together called a *frame*.
2. Strip the frame from the typed code. What is left should be the secret.
3. Compare it with a scrypt hash (N = 32768, r = 8, p = 1). The secret first goes through HMAC with a server-side pepper, so a stolen database alone is not enough to start guessing.
4. Mark the frame as used. A unique key in the database lets only one of several simultaneous requests win.
5. If the account has a passkey, issue a five-minute ticket for step 2 instead of a session.

### Two choices worth explaining

**Why store the used frame and not the used code?** A fast hash of the full code would let someone with the database test guesses for the secret quickly and skip scrypt. The frame contains nothing secret, and since a user's secret is constant, "same frame" already means "same code".

**Why always three scrypt runs?** Unknown user, wrong variable part and wrong secret all do the same slow work and return the same message. Otherwise response time would tell an attacker which half they got right.

## Threats

| Threat | Defence | What remains |
| --- | --- | --- |
| Code seen or recorded, then reused | Expires within two minutes, works once | A code that was never used can be used by a thief inside that window |
| Attacker works out the rule from a code | Attempt limit, warning at sign-up, passkey | **Weak without a passkey**, see below |
| Fake login page | A passkey only answers to the real origin | Without a passkey, a live relay works |
| Secret already leaked elsewhere | Checked against Have I Been Pwned at sign-up and change; only 5 characters of a hash are sent | Skipped when that service is down |
| Password guessing | At least 15 characters, as NIST SP 800-63B-4 requires for a single factor. 5 attempts per account and 40 per address in 10 minutes, counted before checking | Someone can lock a user out of code login for 10 minutes. Passkey-only login keeps working |
| Database stolen | Peppered scrypt for secrets; hashes for tokens and recovery codes; only public keys for passkeys | Rules are readable. With the pepper too, weak secrets can be guessed |
| Session cookie stolen | HttpOnly, SameSite=Strict, `__Host-` on HTTPS, 12-hour limit; fresh proof before security changes | The thief can read the account page until the session ends |
| Request forged by another site | Exact Origin check on every POST | |
| Copied authenticator | Signature counter check, critical log entry | Synced passkeys report no counter, so this does not cover them |
| Lost device | Recovery code plus variable password | Losing both locks the account for good |
| Malicious pattern | Own parser, no `eval`, limits on length, depth and size | |

## Attack simulation

`npm run attack:sim` steals 1,000 codes per pattern, each with a random 15-character secret and a random time in the year. The seed is fixed, so results repeat.

```
1000 stolen codes per pattern, 5 guesses each, fixed seed

Pattern              replay +5min replay +1day saw 1 code saw 2 codes
Simple                       0.0%       100.0%      96.2%       99.3%
Mixed                        0.0%         0.0%      95.6%       99.3%
Mental maths                 0.0%         0.0%       1.1%       97.0%
Even / odd days              0.0%         0.0%      29.7%       38.6%
```

The informed attacker knows when each code was typed. It tries to explain every piece of a code as any date or time value in the app (plain, reversed, uppercase, or such a value plus a fixed number), treats what is left as the secret, and rebuilds the code for a random moment 5 minutes to 30 days later. With two codes, it keeps only explanations that produce both. It submits its 5 best guesses, which is the server's attempt limit.

**How to read it.** The first two columns are facts about the design. The last two are *lower bounds*: they measure this attacker, not every attacker.

- One code is enough for patterns that show the time or date plainly.
- Mental maths hides well in one code, because there are many ways to explain a number. Two codes remove nearly all of them.
- The even / odd rule scores lower because this attacker cannot model an IF. A person could.

**What building it taught.** Two versions of the attacker were too weak and made patterns look strong. The first ignored single letters and opened 25% of "Mixed" accounts; adding weekday initials raised that to 97%. A later one ranked clever guesses above obvious ones and dropped to 45% on the *simplest* pattern. A security score is only as good as the attacker behind it.

So the variable part protects against reuse, not against analysis. Accounts that matter need the passkey.

## Sign in with UVAS

The design follows [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html), the current best practice for OAuth.

| Threat | Defence |
| --- | --- |
| Link that bounces people to a fake site | Return addresses must match a registered one exactly. Errors about the address are shown on UVAS and never redirected |
| Code stolen on the way back | PKCE with S256 is required, the code lives one minute and works once |
| Code used twice | The access token it produced is cancelled, with a critical log entry |
| Two apps comparing users | Each app gets a different user id |
| App unsure how strong the sign-in was | `amr` and `auth_time` tell it, and it can ask for a fresh sign-in |
| Signing key stolen from the database | Encrypted with AES-256-GCM using a key that is not in the database |

Not supported on purpose: the implicit flow, refresh tokens and client secrets. Key rotation is manual.

## Out of scope

Malware on the user's device, a compromised server, and denial of service at network level.
