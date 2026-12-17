-- Marketing follow-up tracking (Contacted / Booked / Skipped), shared by the whole team.
create table if not exists public.marketing_followups (
  follow_key    text primary key,          -- e.g. occasion:<phone>:Birthday:2027-03-04
  kind          text not null,             -- occasion | review | winback | festival | thanks | setting
  customer_name text,
  customer_phone text,
  status        text not null check (status in ('contacted','booked','skipped')),
  note          text,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references auth.users(id) on delete set null
);

alter table public.marketing_followups enable row level security;

-- Signed-in staff can read and update follow-ups. Visitors who are not signed in cannot.
drop policy if exists "staff read followups"   on public.marketing_followups;
drop policy if exists "staff write followups"  on public.marketing_followups;
create policy "staff read followups"  on public.marketing_followups for select to authenticated using (true);
create policy "staff write followups" on public.marketing_followups for all    to authenticated using (true) with check (true);

select 'marketing_followups ready' as result;
