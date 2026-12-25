-- ============================================================================
-- 0002: variable-password login, passkey sign-in and account recovery
--
-- UVAS is its own identity provider, so accounts live in public.profiles and no
-- longer mirror Supabase auth.users. Only the UVAS server reads these tables.
-- ============================================================================

alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles alter column id set default gen_random_uuid();
create unique index if not exists idx_profiles_username_lower on public.profiles (lower(username));

-- The recipe is stored readable (it is not a secret). The constant part is
-- stored only as a peppered scrypt hash.
create table public.login_credentials (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  recipe_dsl text not null check (char_length(recipe_dsl) between 1 and 2000),
  join_separator text not null default '' check (char_length(join_separator) <= 4),
  secret_hash text not null,
  updated_at timestamptz not null default now()
);

-- One row per accepted code. It holds a hash of the VARIABLE part only: hashing
-- the full code here with a fast hash would undo the slow hash above.
create table public.used_code_frames (
  user_id uuid not null references public.profiles(id) on delete cascade,
  frame_hash text not null,
  used_at timestamptz not null default now(),
  primary key (user_id, frame_hash)
);

-- Proof that step 1 (variable password) passed while step 2 (passkey) is pending.
create table public.login_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text unique not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.auth_throttle (
  bucket text primary key,
  attempts integer not null,
  window_ends_at timestamptz not null
);

alter table public.authentication_sessions drop constraint if exists authentication_sessions_auth_mode_check;
alter table public.authentication_sessions add constraint authentication_sessions_auth_mode_check
  check (auth_mode in ('automatic', 'manual', 'hybrid', 'recovery'));
-- Last time the user proved who they are; sensitive actions need this to be recent.
alter table public.authentication_sessions add column verified_at timestamptz not null default now();

alter table public.authentication_challenges drop constraint if exists authentication_challenges_purpose_check;
alter table public.authentication_challenges add constraint authentication_challenges_purpose_check
  check (purpose in ('registration', 'authentication', 'second_factor', 'step_up'));

-- ----------------------------------------------------------------------------
-- Tighten 0001: these policies let a signed-in Supabase client rewrite its own
-- public key, signature counter or session expiry directly.
-- ----------------------------------------------------------------------------
drop policy if exists "Users update own registered devices" on public.registered_devices;
drop policy if exists "Users revoke own sessions" on public.authentication_sessions;
drop policy if exists "Users view own active challenges" on public.authentication_challenges;
drop policy if exists "Users view own recovery methods" on public.recovery_methods;

-- RLS on with no policy means: no access except for the server's own connection.
alter table public.login_credentials enable row level security;
alter table public.used_code_frames enable row level security;
alter table public.login_tickets enable row level security;
alter table public.auth_throttle enable row level security;

-- ----------------------------------------------------------------------------
-- The audit log can only grow. The single allowed change is clearing user_id
-- when an account is deleted.
-- ----------------------------------------------------------------------------
create or replace function public.protect_audit_log() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.user_id is null
     and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') then
    return new;
  end if;
  raise exception 'audit_logs is append-only';
end;
$$;

create trigger audit_logs_append_only
  before update or delete on public.audit_logs
  for each row execute function public.protect_audit_log();
