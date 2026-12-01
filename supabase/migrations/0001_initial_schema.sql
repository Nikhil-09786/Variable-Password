-- ============================================================================
-- UVAS (Universal Variable Authentication System)
-- Initial PostgreSQL / Supabase Migration (0001_initial_schema.sql)
--
-- Security Principles:
--   1. Never store users' private authentication keys in the database.
--   2. Pattern definitions are personalization/UX rules, NOT standalone auth secrets.
--   3. Challenges are strictly single-use with short expiration windows.
--   4. Row Level Security (RLS) enforces strict tenant/user isolation.
--   5. Service-role keys must never be exposed to client browsers.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Shared updated_at trigger helper
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (char_length(username) between 3 and 40),
  display_name text not null check (char_length(display_name) between 1 and 80),
  default_timezone text not null default 'UTC',
  preferred_auth_mode text not null default 'hybrid'
    check (preferred_auth_mode in ('automatic', 'manual', 'hybrid')),
  privacy_allow_device_context boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 2. patterns
-- ----------------------------------------------------------------------------
create table if not exists public.patterns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '',
  purpose text not null default 'personal'
    check (purpose in ('personal', 'banking', 'work', 'backup', 'custom')),
  status text not null default 'draft'
    check (status in ('draft', 'active', 'archived')),
  current_version integer not null default 1 check (current_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_patterns_user_status on public.patterns(user_id, status);

create trigger set_patterns_updated_at
  before update on public.patterns
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 3. pattern_versions
-- Immutable snapshots of a pattern's AST/definition for version history
-- ----------------------------------------------------------------------------
create table if not exists public.pattern_versions (
  id uuid primary key default gen_random_uuid(),
  pattern_id uuid not null references public.patterns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  version_number integer not null check (version_number >= 1),
  ast_definition jsonb not null,
  expression_dsl text not null default '',
  change_note text not null default '',
  created_at timestamptz not null default now(),
  unique (pattern_id, version_number)
);

create index if not exists idx_pattern_versions_pattern on public.pattern_versions(pattern_id, version_number desc);

-- ----------------------------------------------------------------------------
-- 4. pattern_variables
-- Normalized variable bindings & formatting metadata used inside a version
-- ----------------------------------------------------------------------------
create table if not exists public.pattern_variables (
  id uuid primary key default gen_random_uuid(),
  pattern_version_id uuid not null references public.pattern_versions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  variable_key text not null,
  category text not null check (category in ('time', 'date', 'advanced')),
  format_id text not null,
  transformations jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_pattern_variables_version on public.pattern_variables(pattern_version_id, sort_order);

-- ----------------------------------------------------------------------------
-- 5. pattern_rules
-- Conditional logic rules (IF / ELSE IF / ELSE) attached to a pattern version
-- ----------------------------------------------------------------------------
create table if not exists public.pattern_rules (
  id uuid primary key default gen_random_uuid(),
  pattern_version_id uuid not null references public.pattern_versions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rule_type text not null check (rule_type in ('if', 'else_if', 'else')),
  condition_ast jsonb,
  branch_ast jsonb not null,
  priority integer not null default 0 check (priority >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_pattern_rules_version on public.pattern_rules(pattern_version_id, priority);

-- ----------------------------------------------------------------------------
-- 6. registered_devices
-- Stores WebAuthn / Passkey PUBLIC keys only. Private keys remain on user hardware.
-- ----------------------------------------------------------------------------
create table if not exists public.registered_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_name text not null check (char_length(device_name) between 1 and 80),
  credential_id text unique not null,
  public_key_cose bytea not null,
  sign_count bigint not null default 0 check (sign_count >= 0),
  transports text[] not null default '{}',
  aaguid text,
  device_type text not null default 'multiDevice'
    check (device_type in ('singleDevice', 'multiDevice')),
  backed_up boolean not null default false,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_registered_devices_user on public.registered_devices(user_id);

-- ----------------------------------------------------------------------------
-- 7. applications
-- Developer-registered OAuth 2.0 / OIDC relying-party applications
-- ----------------------------------------------------------------------------
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '',
  client_id text unique not null,
  client_type text not null default 'public_pkce'
    check (client_type in ('public_pkce', 'confidential')),
  client_secret_hash text,
  redirect_uris text[] not null default '{}',
  allowed_origins text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_applications_owner on public.applications(owner_id);

create trigger set_applications_updated_at
  before update on public.applications
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 8. authentication_challenges
-- Ephemeral single-use cryptographic WebAuthn challenges
-- ----------------------------------------------------------------------------
create table if not exists public.authentication_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  application_id uuid references public.applications(id) on delete cascade,
  purpose text not null check (purpose in ('registration', 'authentication', 'recovery')),
  challenge_b64url text unique not null,
  rp_id text not null,
  expected_origin text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);

create index if not exists idx_auth_challenges_expires on public.authentication_challenges(expires_at);

-- ----------------------------------------------------------------------------
-- 9. authentication_sessions
-- Server-managed authenticated sessions (HTTP-only cookie backed)
-- ----------------------------------------------------------------------------
create table if not exists public.authentication_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_id uuid references public.registered_devices(id) on delete set null,
  session_token_hash text unique not null,
  auth_mode text not null check (auth_mode in ('automatic', 'manual')),
  ip_hash text,
  user_agent text,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_auth_sessions_user on public.authentication_sessions(user_id, expires_at desc);

-- ----------------------------------------------------------------------------
-- 10. connected_apps
-- Per-user app connections and hybrid authentication preferences
-- ----------------------------------------------------------------------------
create table if not exists public.connected_apps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  pattern_id uuid references public.patterns(id) on delete set null,
  preferred_mode text not null default 'hybrid'
    check (preferred_mode in ('automatic', 'manual', 'hybrid')),
  scopes text[] not null default array['openid', 'profile'],
  revoked_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, application_id)
);

create index if not exists idx_connected_apps_user on public.connected_apps(user_id);

-- ----------------------------------------------------------------------------
-- 11. recovery_methods
-- Hashed recovery codes and backup verification metadata
-- ----------------------------------------------------------------------------
create table if not exists public.recovery_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  method_type text not null check (method_type in ('recovery_code_set', 'backup_passkey', 'verified_email')),
  label text not null,
  secret_hash text,
  remaining_uses integer not null default 0 check (remaining_uses >= 0),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_recovery_methods_user on public.recovery_methods(user_id);

-- ----------------------------------------------------------------------------
-- 12. audit_logs
-- Immutable security event log
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  actor_ip_hash text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_user_created on public.audit_logs(user_id, created_at desc);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.patterns enable row level security;
alter table public.pattern_versions enable row level security;
alter table public.pattern_variables enable row level security;
alter table public.pattern_rules enable row level security;
alter table public.registered_devices enable row level security;
alter table public.applications enable row level security;
alter table public.authentication_challenges enable row level security;
alter table public.authentication_sessions enable row level security;
alter table public.connected_apps enable row level security;
alter table public.recovery_methods enable row level security;
alter table public.audit_logs enable row level security;

-- profiles
create policy "Users view own profile" on public.profiles
  for select using (auth.uid() = id);
create policy "Users insert own profile" on public.profiles
  for insert with check (auth.uid() = id);
create policy "Users update own profile" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- patterns
create policy "Users manage own patterns" on public.patterns
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- pattern_versions
create policy "Users manage own pattern versions" on public.pattern_versions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- pattern_variables
create policy "Users manage own pattern variables" on public.pattern_variables
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- pattern_rules
create policy "Users manage own pattern rules" on public.pattern_rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- registered_devices (revocation/naming only; key writes happen via verified server API)
create policy "Users view own registered devices" on public.registered_devices
  for select using (auth.uid() = user_id);
create policy "Users update own registered devices" on public.registered_devices
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- applications
create policy "Developers manage own applications" on public.applications
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- authentication_challenges (managed strictly by server APIs with service role)
create policy "Users view own active challenges" on public.authentication_challenges
  for select using (auth.uid() = user_id);

-- authentication_sessions
create policy "Users view own sessions" on public.authentication_sessions
  for select using (auth.uid() = user_id);
create policy "Users revoke own sessions" on public.authentication_sessions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- connected_apps
create policy "Users manage own connected apps" on public.connected_apps
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- recovery_methods
create policy "Users view own recovery methods" on public.recovery_methods
  for select using (auth.uid() = user_id);

-- audit_logs (read-only for owner; server writes only)
create policy "Users view own audit logs" on public.audit_logs
  for select using (auth.uid() = user_id);
