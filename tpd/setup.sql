-- TP Documentation workbench: schema in the Transfer Pricing Supabase project (ref fqxxrqjrbhrifybzxvly).
-- Applied as migration "tpd_workbench". Kept here for reference. No client data is kept in this repository.
-- RLS is on with no client policies: the page reads and writes only through the tpd-api Edge Function.
create table public.tpd_jobs (
  id text primary key,
  client text not null default '',
  fye text not null default '',
  data jsonb not null,
  created_by text not null default '',
  created_by_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);
comment on table public.tpd_jobs is 'TP documentation client years (one row per client and financial year), shared by staff with access. Access only via tpd-api Edge Function.';
alter table public.tpd_jobs enable row level security;

create table public.tpd_files (
  id text primary key,
  job_id text not null references public.tpd_jobs(id) on delete cascade,
  name text not null default '',
  kind text not null default 'other' check (kind in ('fs','prior','queries','soa','bench','master','other')),
  chars integer not null default 0,
  scanned boolean not null default false,
  text text,
  added_by text not null default '',
  added_at timestamptz not null default now()
);
comment on table public.tpd_files is 'Text read in the browser from source files of a TP documentation client year. Access only via tpd-api.';
create index tpd_files_job_idx on public.tpd_files(job_id);
alter table public.tpd_files enable row level security;
