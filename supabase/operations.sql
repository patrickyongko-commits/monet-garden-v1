-- Operations page: recurring shop tasks. Run once in Supabase SQL Editor of project mluseqeulghzaqmoxhkl. Safe to re-run.
create table if not exists public.operations_tasks (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  every_days  integer not null default 1 check (every_days between 1 and 365),
  start_date  date not null default (now() at time zone 'Asia/Kuching')::date,  -- first due day, used until the task is done once
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);

-- One row each time a task is done. The next due day is the latest done_on + every_days.
create table if not exists public.operations_log (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.operations_tasks(id) on delete cascade,
  done_on     date not null,
  done_by     uuid default auth.uid() references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (task_id, done_on)
);

alter table public.operations_tasks enable row level security;
alter table public.operations_log   enable row level security;

-- Signed-in staff can read and update. Visitors who are not signed in cannot.
drop policy if exists "staff operations tasks" on public.operations_tasks;
drop policy if exists "staff operations log"   on public.operations_log;
create policy "staff operations tasks" on public.operations_tasks for all to authenticated using (true) with check (true);
create policy "staff operations log"   on public.operations_log   for all to authenticated using (true) with check (true);

-- The first two tasks (only when the list is still empty).
insert into public.operations_tasks (name, every_days)
select v.name, 2 from (values ('倒水'), ('浇花')) as v(name)
where not exists (select 1 from public.operations_tasks);

notify pgrst, 'reload schema';
select name, every_days, start_date from public.operations_tasks where deleted_at is null;
