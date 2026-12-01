# UVAS — Architecture & Phase 1 Blueprint

## 1. Core Architectural Philosophy

**UVAS (Universal Variable Authentication System)** separates **human-centric pattern personalization** from **cryptographic proof of identity**:

- **Patterns are NOT secrets**: Date, time, day-of-week, and deterministic transformations are predictable inputs. They provide a memorable, dynamic, personalized interaction layer (Manual / Hybrid UX), never standalone cryptographic proof.
- **Cryptographic Identity**: Real authentication relies on WebAuthn / FIDO2 passkeys (asymmetric device-bound key pairs), unique single-use server challenges, origin/RP ID verification, and HTTP-only session tokens.
- **Restricted AST Pattern Engine**: User patterns compile into a strictly typed, depth-bounded Abstract Syntax Tree (AST). Arbitrary JavaScript, Python, or `eval()` is never executed.

## 2. Six Modular Subsystems

1. **User Application (`src/app/`)**: Next.js App Router UI, responsive navigation shell, dashboards, and user workflows.
2. **Pattern Studio (`src/components/studio/`)**: Visual node/block builder, Variable Library, Format & Transformation pipeline, Conditional Logic builder (`IF` / `ELSE IF` / `ELSE`), Drag-and-Drop arrangement, Templates, Version History, and Restricted DSL Editor.
3. **Pattern Evaluation Engine (`src/lib/pattern-engine/`)**: Pure TypeScript deterministic evaluator (`evaluatePattern`), date/time timezone extractor (`Intl.DateTimeFormat`), Roman numeral & format converters, string/math/formatting transformers, restricted DSL parser (`parseExpressionDsl`) and serializer (`serializeAstToDsl`), and step-by-step execution tracer.
4. **Authentication Engine (`Phase 3–4`)**: WebAuthn challenge generation, single-use challenge validation, signature verification, hybrid manual + passkey orchestration, session lifecycle.
5. **Cryptographic Security Layer (`Phase 3–4`)**: RP/Origin validation, rate limiting, CSRF protection, recovery code hashing, audit logging.
6. **Developer Integration Platform (`Phase 5`)**: OAuth 2.0 Authorization Code + PKCE, OpenID Connect IdP endpoints, application registry, SDKs.

## 3. Proposed Folder Structure

```text
Variable-Password/
├── docs/
│   └── ARCHITECTURE.md
├── supabase/
│   └── migrations/
│       └── 0001_initial_schema.sql
├── src/
│   ├── app/
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   ├── page.tsx                  # Landing page & orbital architecture overview
│   │   ├── studio/page.tsx           # Pattern Studio (Visual + DSL + Live Preview)
│   │   ├── simulator/page.tsx        # Dedicated Pattern Simulator & Trace Inspector
│   │   ├── patterns/page.tsx         # My Patterns (CRUD, Archive, Version History)
│   │   └── architecture/page.tsx     # Honest Security & Schema Roadmap (Phases 2–6)
│   ├── components/
│   │   ├── layout/
│   │   │   ├── AppShell.tsx
│   │   │   └── SecurityBanner.tsx
│   │   ├── studio/
│   │   │   ├── VariableLibraryPanel.tsx
│   │   │   ├── PatternCanvas.tsx
│   │   │   ├── BlockInspector.tsx
│   │   │   ├── ConditionEditor.tsx
│   │   │   ├── DslEditorPanel.tsx
│   │   │   ├── TemplatePickerModal.tsx
│   │   │   └── VersionHistoryDrawer.tsx
│   │   └── simulator/
│   │       └── SimulatorPanel.tsx
│   └── lib/
│       ├── pattern-engine/
│       │   ├── types.ts              # Strict AST, Variable, Transform, Trace types
│       │   ├── variables.ts          # Variable catalog (Time, Date, Advanced) + extraction
│       │   ├── transformations.ts    # String, Math, Formatting operations (zero-preserving)
│       │   ├── conditions.ts         # IF / ELSE IF / ELSE + AND / OR / NOT evaluator
│       │   ├── evaluator.ts          # Depth-bounded AST evaluator with full step trace
│       │   ├── dsl.ts                # Restricted Expression Language parser & serializer
│       │   ├── templates.ts          # Seeded starter templates
│       │   └── __tests__/
│       │       └── engine.test.ts    # Comprehensive Vitest suite
│       └── storage/
│           └── pattern-store.ts      # Repository abstraction (localStorage in Phase 1, Supabase in Phase 2)
├── package.json
├── tsconfig.json
├── next.config.ts
├── postcss.config.mjs
└── vitest.config.ts
```

## 4. Development Phases

- **Phase 1 (Current)**: Pattern Studio, Variable Library, Formats, Transformations, Conditional Logic, Drag-and-Drop Arrangement, Restricted Expression DSL, Pattern Simulator, Pattern Management + Version History, Initial DB Migration.
- **Phase 2**: Supabase Auth, Profiles, Postgres Pattern Persistence with RLS, User Dashboard & Settings.
- **Phase 3**: WebAuthn / Passkey registration, single-use cryptographic challenges, verification, Device Management.
- **Phase 4**: Hybrid Authentication Mode (Manual Pattern UX + Passkey authorization), Recovery Codes, Audit Logs.
- **Phase 5**: Developer Portal, OAuth 2.0 + PKCE, OpenID Connect IdP, TypeScript/React/Next.js/Node.js SDKs.
- **Phase 6**: Security Audit, Rate Limiting, Penetration & Performance Testing, Production Vercel Deployment.
