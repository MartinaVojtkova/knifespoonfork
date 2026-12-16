-- No food in the canteen at the weekend, so weekend days can't be logged.
-- (All existing entries are Monday–Friday, so this applies cleanly.)
alter table public.entries drop constraint if exists entries_weekday;
alter table public.entries
  add constraint entries_weekday check (extract(isodow from day) between 1 and 5);
