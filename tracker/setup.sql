-- TP Engagement Tracker: schema in the Transfer Pricing Supabase project (ref fqxxrqjrbhrifybzxvly).
-- Already applied as migration "tp_engagement_tracker". Kept here for reference.
-- The 269 engagement lines (master check-up as at 5 Dec 2026) were loaded into the database directly;
-- client data is deliberately NOT kept in this public repository.
-- RLS is on with no client policies: the page reads and writes only through the tp-tracker-api Edge Function.
create table public.tp_engagements (
  no integer primary key,
  client text not null,
  client_group text not null default '',
  location text not null default '',
  fy text not null default '',
  fy_latest text not null default '',
  doc_type_raw text not null default '',
  doc_type text not null default '',
  status text not null check (status in ('Completed','Final issued, unsigned','Awaiting sign-off','Draft / in progress','Not started','On hold / dropped')),
  evidence text not null default '',
  signed text check (signed in ('Yes','No')),
  final_status text check (final_status in ('Not Yet Started','WIP','Draft Sent','Final Sent')),
  init_inv_no text,
  init_inv_amt numeric(14,2) check (init_inv_amt >= 0),
  init_paid text check (init_paid in ('Yes','No','Waived')),
  final_inv_no text,
  final_inv_amt numeric(14,2) check (final_inv_amt >= 0),
  final_paid text check (final_paid in ('Yes','No','Waived')),
  updated_at timestamptz,
  updated_by text,
  created_at timestamptz not null default now()
);
alter table public.tp_engagements enable row level security;

create table public.tp_engagement_log (
  id bigint generated always as identity primary key,
  no integer not null references public.tp_engagements(no) on delete cascade,
  changes jsonb not null,
  changed_by text not null default '',
  changed_by_email text not null default '',
  changed_at timestamptz not null default now()
);
create index tp_engagement_log_no_idx on public.tp_engagement_log(no);
alter table public.tp_engagement_log enable row level security;
