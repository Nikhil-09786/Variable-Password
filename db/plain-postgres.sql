-- Migration 0001 was written for Supabase, which ships an "auth" schema.
-- This creates the two pieces it refers to, so the same migrations also run on
-- plain PostgreSQL and on the embedded development database.
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid
  language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
