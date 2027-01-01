-- TPD Preparation app: schema in the Transfer Pricing Supabase project (ref fqxxrqjrbhrifybzxvly).
-- Applied as migration "tpd_preparation_app". Kept here for reference. No client data is kept in this public repository.
-- RLS is on with no client policies, and browser roles have no grants: access is only through the tpd-prep-api Edge Function.
-- Source documents are not stored. They are read, and only the figures staff accept are saved.
create table public.tpd_cases (
  id uuid primary key default gen_random_uuid(),
  client text not null check (length(client) between 1 and 200),
  fye date not null,
  status text not null default 'In progress' check (status in ('In progress','Draft sent','Final sent')),
  archived boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);
comment on table public.tpd_cases is 'TPD Preparation: one row per client and financial year. Access only via tpd-prep-api.';
alter table public.tpd_cases enable row level security;
revoke all on public.tpd_cases from anon, authenticated;

create table public.tpd_case_log (
  id bigint generated always as identity primary key,
  case_id uuid not null references public.tpd_cases(id) on delete cascade,
  action text not null,
  changed_by text not null default '',
  changed_by_email text not null default '',
  changed_at timestamptz not null default now()
);
comment on table public.tpd_case_log is 'TPD Preparation: who saved, archived or used AI reading on a case, and when. Access only via tpd-prep-api.';
create index tpd_case_log_case_idx on public.tpd_case_log(case_id);
alter table public.tpd_case_log enable row level security;
revoke all on public.tpd_case_log from anon, authenticated;
