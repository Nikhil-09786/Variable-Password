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
| Password guessing | 5 attempts per account and 40 per address in 10 minutes, counted before checking | Someone can lock a user out of code login for 10 minutes. Passkey-only login keeps working |
| Database stolen | Peppered scrypt for secrets; hashes for tokens and recovery codes; only public keys for passkeys | Rules are readable. With the pepper too, weak secrets can be guessed |
| Session cookie stolen | HttpOnly, SameSite=Strict, `__Host-` on HTTPS, 12-hour limit; fresh proof before security changes | The thief can read the account page until the session ends |
| Request forged by another site | Exact Origin check on every POST | |
| Copied authenticator | Signature counter check, critical log entry | Synced passkeys report no counter, so this does not cover them |
| Lost device | Recovery code plus variable password | Losing both locks the account for good |
| Malicious pattern | Own parser, no `eval`, limits on length, depth and size | |

## Attack simulation

`npm run attack:sim` steals 1,000 codes per pattern, each with a random 10-character secret and a random time in the year. The seed is fixed, so results repeat.

```
1000 stolen codes per pattern, 5 guesses each, fixed seed

Pattern              replay +5min replay +1day informed attacker
Simple                       0.0%       100.0%             99.6%
Mixed                        0.0%         0.0%             96.9%
Mental maths                 0.0%         0.0%              0.4%
Even / odd days              0.0%         0.0%              2.4%
```

The informed attacker sees one code and the time it was typed. It tries to explain every piece of the code as any date or time value in the app (plain, reversed, uppercase, or the time plus a fixed number), treats what is left as the secret, and rebuilds the code for a random moment 5 minutes to 30 days later. It submits its 5 best guesses, which is the server's attempt limit.

**How to read it.** The first two columns are facts about the design. The last is a *lower bound*: it measures this attacker, not every attacker. "Mental maths" scores well partly because this attacker does not try adding numbers to two-digit values. Someone who sees two codes can compare them and find the secret, and someone who knows the exact rule needs only one. An earlier version that ignored single letters opened just 25% of "Mixed" accounts. Teaching it about weekday initials raised that to 97%.

So the variable part protects against reuse, not against analysis. Accounts that matter need the passkey.

## Out of scope

Malware on the user's device, a compromised server, and denial of service at network level.
