-- ============================================================================
-- 0003: "Sign in with UVAS" (OpenID Connect provider)
-- ============================================================================

-- The built-in demo app belongs to nobody.
alter table public.applications alter column owner_id drop not null;

-- Private keys are encrypted by the server before they reach the database.
create table public.signing_keys (
  kid text primary key,
  public_jwk jsonb not null,
  private_key_encrypted text not null,
  created_at timestamptz not null default now()
);

create table public.authorization_codes (
  code_hash text primary key,
  application_id uuid not null references public.applications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null,
  nonce text,
  scopes text[] not null,
  auth_mode text not null,
  auth_time timestamptz not null,
  expires_at timestamptz not null,
  consumed_at timestamptz
);

create table public.access_tokens (
  token_hash text primary key,
  -- Lets us cancel the token if its code is ever presented a second time.
  code_hash text not null references public.authorization_codes(code_hash) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  scopes text[] not null,
  expires_at timestamptz not null
);

create index idx_access_tokens_code on public.access_tokens(code_hash);
create index idx_access_tokens_grant on public.access_tokens(user_id, application_id);

alter table public.signing_keys enable row level security;
alter table public.authorization_codes enable row level security;
alter table public.access_tokens enable row level security;

-- 0001 let a signed-in Supabase client edit these directly.
drop policy if exists "Developers manage own applications" on public.applications;
drop policy if exists "Users manage own connected apps" on public.connected_apps;
