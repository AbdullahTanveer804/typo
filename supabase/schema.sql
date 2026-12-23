-- TYPO — Supabase PostgreSQL Schema
-- Run this in the Supabase SQL Editor to initialize Cloud Mode.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profiles (lightweight multi-user desks with salted scrypt PIN hashes)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  avatar_stamp text not null default 'shield',
  accent_color text not null default '#b8860b',
  pin_hash text not null,
  pin_salt text not null,
  theme_id text not null default 'wwii',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Documents (strictly isolated per profile_id)
-- ---------------------------------------------------------------------------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  file_number int not null,
  title text not null default 'Untitled',
  first_line text not null default '',
  content_json jsonb not null default '{}'::jsonb,
  page_count int not null default 1,
  status text not null default 'filed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_documents_profile_id
  on public.documents(profile_id);

create index if not exists idx_documents_profile_updated
  on public.documents(profile_id, updated_at desc);

create unique index if not exists idx_documents_profile_file_number
  on public.documents(profile_id, file_number);

-- Auto-update updated_at on row modification
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_documents_updated_at on public.documents;
create trigger trg_documents_updated_at
  before update on public.documents
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS)
-- All access goes through Next.js Route Handlers using the server-only
-- SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS. Direct anon access is blocked.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.documents enable row level security;

-- ---------------------------------------------------------------------------
-- Storage bucket for future media attachments (private by default)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('typo-media', 'typo-media', false)
on conflict (id) do nothing;
