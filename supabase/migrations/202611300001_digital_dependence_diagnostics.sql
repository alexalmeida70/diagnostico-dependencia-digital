create extension if not exists pgcrypto;

create table if not exists public.digital_dependence_diagnostics (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  email text not null,
  company text not null,
  job_title text not null,
  answers jsonb not null,
  score smallint not null check (score between 0 and 100),
  score_band text not null,
  report_token_hash text not null unique check (report_token_hash ~ '^[a-f0-9]{64}$'),
  consent_at timestamptz not null,
  marketing_opt_in boolean not null default false,
  marketing_consent_at timestamptz,
  source text not null default 'LP Diagnóstico Dependência Digital'
);

alter table public.digital_dependence_diagnostics add column if not exists marketing_opt_in boolean not null default false;
alter table public.digital_dependence_diagnostics add column if not exists marketing_consent_at timestamptz;

create index if not exists digital_diagnostics_created_at_idx on public.digital_dependence_diagnostics (created_at desc);
create index if not exists digital_diagnostics_email_idx on public.digital_dependence_diagnostics (lower(email));
alter table public.digital_dependence_diagnostics enable row level security;
revoke all on public.digital_dependence_diagnostics from anon, authenticated;
grant all on public.digital_dependence_diagnostics to service_role;

