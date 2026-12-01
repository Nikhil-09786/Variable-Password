# UVAS — Universal Variable Authentication System

A programmable, variable-driven authentication platform designed to pair customizable pattern experiences with cryptographic WebAuthn / passkey security.

> **Security Boundary:** Predictable date, time, and mathematical pattern outputs are personalization/interaction experiences, **never** standalone authentication secrets. Real identity verification relies on device-bound WebAuthn passkeys and single-use server challenges.

## Current Status: Phase 1 Complete

Phase 1 delivers the core Pattern Studio, Evaluation Engine, Simulator, Pattern Management, and initial PostgreSQL/Supabase RLS schema:

- **Pattern Evaluation Engine (`src/lib/pattern-engine/`)**
  - Categorized Variable Library (Time, Date, Advanced) with selectable formats (including Roman numeral months and zero-preserving strings vs numbers)
  - Transformation Engine: String (`REVERSE`, `UPPERCASE`, `LOWERCASE`, `FIRST_CHAR`, `LAST_CHAR`, `EXTRACT`, `APPEND`/`PREPEND`), Math (`ADD`, `SUBTRACT`, `MULTIPLY`, `MODULO`, `ABS`, `DIGIT_SUM`, `REVERSE_DIGITS`), and Formatting (`LEADING_ZEROS`, `REMOVE_SPACES`, `PAD`, `SEPARATOR`, `WRAP`)
  - Conditional Logic Engine (`IF` / `ELSE IF` / `ELSE`, `AND`, `OR`, `NOT`, `IS EVEN`, `IS ODD`, `CONTAINS`, nested rules up to safe max depth)
  - Restricted Expression Language parser & serializer (strict AST grammar, zero `eval()`, zero arbitrary JS/Python)
- **Pattern Studio (`src/app/studio/page.tsx`)**
  - Visual drag-and-drop block arrangement, inline conditional builder, transformation pipeline inspector, restricted DSL editor, starter templates, and versioned saving
- **Pattern Simulator (`src/app/simulator/page.tsx`)**
  - Test custom dates, times, IANA time zones, yesterday/tomorrow presets, variable snapshots, step-by-step transformation traces, and condition branch inspection
- **My Patterns (`src/app/patterns/page.tsx`)**
  - Create, edit, duplicate, rename, archive, delete, export JSON, and restore version history snapshots
- **Initial Database Schema (`supabase/migrations/0001_initial_schema.sql`)**
  - All 12 Supabase/PostgreSQL tables with Row Level Security (RLS) policies ready for Phase 2–5

## Tech Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript (strict)
- **Styling:** Tailwind CSS v4
- **Testing:** Vitest
- **Database Blueprint:** Supabase / PostgreSQL + RLS

## Getting Started

```bash
npm install
npm test
npm run typecheck
npm run dev
```

Open `http://localhost:3000` in your browser.

## Documentation

See [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) and [`supabase/migrations/0001_initial_schema.sql`](./supabase/migrations/0001_initial_schema.sql).
