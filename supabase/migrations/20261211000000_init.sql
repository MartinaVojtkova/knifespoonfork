-- Knife Spoon Fork: database schema for Supabase (free tier is plenty).
-- Run once: Supabase dashboard → SQL Editor → New query → paste → Run.

-- One row per day. `ord` is the left→right order of the containers,
-- K = knife, S = spoon, F = fork, or MIX when there was no clean order.
create table if not exists public.entries (
  day        date primary key,
  ord        text not null check (ord in ('FKS','FSK','KFS','KSF','SFK','SKF','MIX')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Private audit trail, so vandalism / mistakes can be undone from the dashboard.
-- Not readable through the public API.
create table if not exists public.entries_log (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  op      text not null,
  day     date,
  old_ord text,
  new_ord text
);

create or replace function public.entries_touch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  if tg_op = 'DELETE' then
    insert into public.entries_log(op, day, old_ord) values (tg_op, old.day, old.ord);
    return old;
  end if;
  insert into public.entries_log(op, day, old_ord, new_ord)
    values (tg_op, new.day, case when tg_op = 'UPDATE' then old.ord end, new.ord);
  return new;
end $$;

drop trigger if exists entries_touch on public.entries;
create trigger entries_touch
  before insert or update or delete on public.entries
  for each row execute function public.entries_touch();

-- Row-level security: anyone with the site can read and log days
-- (no accounts - it's an office joke), but only sane dates.
alter table public.entries     enable row level security;
alter table public.entries_log enable row level security;  -- no policies = no public access

drop policy if exists "entries read"   on public.entries;
drop policy if exists "entries insert" on public.entries;
drop policy if exists "entries update" on public.entries;
drop policy if exists "entries delete" on public.entries;

create policy "entries read" on public.entries
  for select to anon, authenticated using (true);
create policy "entries insert" on public.entries
  for insert to anon, authenticated
  with check (day between date '2000-01-01' and current_date + 1);
create policy "entries update" on public.entries
  for update to anon, authenticated using (true)
  with check (day between date '2000-01-01' and current_date + 1);
create policy "entries delete" on public.entries
  for delete to anon, authenticated using (true);

grant select, insert, update, delete on public.entries to anon, authenticated;
revoke all on public.entries_log from anon, authenticated;
