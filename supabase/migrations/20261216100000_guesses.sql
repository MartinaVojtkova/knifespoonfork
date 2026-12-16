-- Daily guessing game + leaderboard.
--
-- Players pick a name + 4-digit PIN (no accounts). They guess the order for today
-- (until 11:30 Copenhagen time) or for the next workday. Guesses stay hidden until
-- the cutoff, then everyone's are shown. Only exact matches score.
-- Evangeline plays too, using the same formula as the fortune-teller panel.
--
-- The tables are private: the page only talks to the ksf_* functions below.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.players (
  id           bigserial primary key,
  name         text not null check (char_length(name) between 1 and 20),
  pin_hash     text,                       -- null = Evangeline (can't be logged into)
  fails        int not null default 0,     -- wrong PINs in a row
  locked_until timestamptz,
  created_at   timestamptz not null default now()
);
create unique index if not exists players_name_key on public.players (lower(name));

create table if not exists public.guesses (
  day        date not null check (extract(isodow from day) between 1 and 5),
  player_id  bigint not null references public.players (id) on delete cascade,
  ord        text not null check (ord in ('FKS','FSK','KFS','KSF','SFK','SKF','MIX')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (day, player_id)
);

alter table public.players enable row level security;  -- no policies = no direct access
alter table public.guesses enable row level security;
revoke all on public.players, public.guesses from anon, authenticated;

insert into public.players (name) values ('Evangeline') on conflict ((lower(name))) do nothing;

-- ------------------------------------------------------------------ helpers
create or replace function public.ksf_now() returns timestamp
language sql stable set search_path = public as $$
  select now() at time zone 'Europe/Copenhagen'
$$;

create or replace function public.ksf_next_workday(d date) returns date
language sql immutable as $$
  select d + case extract(isodow from d)::int when 5 then 3 when 6 then 2 else 1 end
$$;

-- Can people still guess day d?
create or replace function public.ksf_open(d date) returns boolean
language sql stable set search_path = public as $$
  select extract(isodow from d) between 1 and 5
     and not exists (select 1 from entries e where e.day = d)
     and (   (d = ksf_now()::date and ksf_now()::time < time '11:30')
          or (d > ksf_now()::date and d <= ksf_next_workday(ksf_now()::date)))
$$;

-- Can everyone see the guesses for day d?
create or replace function public.ksf_revealed(d date) returns boolean
language sql stable set search_path = public as $$
  select d < ksf_now()::date
      or (d = ksf_now()::date and (ksf_now()::time >= time '11:30' or exists (select 1 from entries e where e.day = d)))
$$;

-- Evangeline's pick for day d. Mirrors renderOracle() in app.js: the average of three
-- add-one-smoothed distributions (overall, what followed the last order, same weekday),
-- compared exactly over a common denominator, ties going to the earlier order.
create or replace function public.ksf_evangeline_pick(d date) returns text
language sql stable set search_path = public as $$
  with e as (select day, ord, lag(ord) over (order by day) as prev from entries where day < d),
  lst as (select ord from e order by day desc limit 1),
  o (ord, idx) as (values ('FKS',1),('FSK',2),('KFS',3),('KSF',4),('SFK',5),('SKF',6),('MIX',7)),
  c as (
    select o.ord, o.idx,
      1 + (select count(*) from e where e.ord = o.ord) as a,
      1 + (select count(*) from e where e.ord = o.ord and e.prev = (select ord from lst)) as b,
      1 + (select count(*) from e where e.ord = o.ord and extract(isodow from e.day) = extract(isodow from d)) as c
    from o),
  s as (select sum(a) as sa, sum(b) as sb, sum(c) as sc from c)
  select c.ord from c, s
  where (select count(*) from e) >= 3
  order by c.a * s.sb * s.sc + c.b * s.sa * s.sc + c.c * s.sa * s.sb desc, c.idx
  limit 1
$$;

-- Evangeline (re)places her guesses for the open days. She may change her mind until
-- the cutoff, like everyone else, e.g. when yesterday gets logged late.
create or replace function public.ksf_evangeline_play() returns void
language plpgsql security definer set search_path = public as $$
declare
  bot bigint;
  d date;
  pick text;
begin
  select id into bot from players where pin_hash is null and lower(name) = 'evangeline';
  if bot is null then return; end if;
  foreach d in array array[ksf_now()::date, ksf_next_workday(ksf_now()::date)] loop
    if ksf_open(d) then
      pick := ksf_evangeline_pick(d);
      if pick is not null then
        insert into guesses (day, player_id, ord) values (d, bot, pick)
        on conflict (day, player_id) do update set ord = excluded.ord, updated_at = now()
          where guesses.ord <> excluded.ord;
      end if;
    end if;
  end loop;
end $$;

-- Checks name + PIN (and creates the player if p_create and the name is new).
-- Returns the player id, or null with a message in err. Never raises, so the
-- wrong-PIN counter is kept: 5 wrong PINs in a row lock the name for 15 minutes.
create or replace function public.ksf_login(p_name text, p_pin text, p_create boolean, out id bigint, out name text, out err text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  n text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  p players;
begin
  if char_length(n) not between 1 and 20 or n ~ '[[:cntrl:]<>]' then
    err := 'Pick a name of 1 to 20 characters.'; return;
  end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then
    err := 'The PIN is 4 digits.'; return;
  end if;
  select * into p from players where lower(players.name) = lower(n) for update;
  if not found then
    if not p_create then err := 'Unknown player. Join again.'; return; end if;
    insert into players (name, pin_hash) values (n, crypt(p_pin, gen_salt('bf', 8)))
      on conflict ((lower(players.name))) do nothing
      returning players.id, players.name into id, name;
    if id is null then err := 'That name was just taken. Try again.'; end if;
    return;
  end if;
  if p.pin_hash is null then
    err := 'That name belongs to a psychic vegetable. Pick another.'; return;
  end if;
  if p.locked_until > now() then
    err := 'Too many wrong PINs. Try again in 15 minutes.'; return;
  end if;
  if crypt(p_pin, p.pin_hash) = p.pin_hash then
    if p.fails > 0 then update players set fails = 0 where players.id = p.id; end if;
    id := p.id; name := p.name; return;
  end if;
  update players set fails = case when p.fails >= 4 then 0 else p.fails + 1 end,
                     locked_until = case when p.fails >= 4 then now() + interval '15 minutes' end
   where players.id = p.id;
  err := case when p_create then 'That name is taken, or the PIN is wrong.' else 'Wrong PIN.' end;
end $$;

-- ------------------------------------------------------- called by the page
-- Join as a new player, or log back in with the same name + PIN.
create or replace function public.ksf_join(p_name text, p_pin text) returns json
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select * into l from ksf_login(p_name, p_pin, true);
  if l.id is null then return json_build_object('ok', false, 'error', l.err); end if;
  return json_build_object('ok', true, 'name', l.name);
end $$;

-- Place (or change) a guess for an open day.
create or replace function public.ksf_guess(p_name text, p_pin text, p_day date, p_ord text) returns json
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select * into l from ksf_login(p_name, p_pin, false);
  if l.id is null then return json_build_object('ok', false, 'error', l.err); end if;
  if p_ord is null or p_ord not in ('FKS','FSK','KFS','KSF','SFK','SKF','MIX') then
    return json_build_object('ok', false, 'error', 'Unknown order.');
  end if;
  if p_day is null or not ksf_open(p_day) then
    return json_build_object('ok', false, 'error', 'Guessing for that day is closed.');
  end if;
  insert into guesses (day, player_id, ord) values (p_day, l.id, p_ord)
  on conflict (day, player_id) do update set ord = excluded.ord, updated_at = now();
  perform ksf_evangeline_play();
  return json_build_object('ok', true);
end $$;

-- Your own guesses for the days that are still open.
create or replace function public.ksf_mine(p_name text, p_pin text) returns json
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select * into l from ksf_login(p_name, p_pin, false);
  if l.id is null then return json_build_object('ok', false, 'error', l.err); end if;
  return json_build_object('ok', true, 'name', l.name, 'guesses', coalesce((
    select json_agg(json_build_object('day', g.day, 'ord', g.ord) order by g.day)
    from guesses g where g.player_id = l.id and g.day >= ksf_now()::date), '[]'::json));
end $$;

-- Everyone's guesses. ord is null while a day is still hidden (except Evangeline's,
-- which are on the page anyway). Also lets Evangeline place her guesses.
create or replace function public.ksf_board() returns table (day date, name text, ord text, bot boolean)
language plpgsql security definer set search_path = public as $$
begin
  perform ksf_evangeline_play();
  return query
    select g.day, p.name,
           case when p.pin_hash is null or ksf_revealed(g.day) then g.ord end,
           p.pin_hash is null
      from guesses g join players p on p.id = g.player_id
     order by g.day, g.created_at;
end $$;

-- Only the four page-facing functions are callable from the site.
revoke execute on function public.ksf_now(), public.ksf_next_workday(date), public.ksf_open(date),
                           public.ksf_revealed(date), public.ksf_evangeline_pick(date),
                           public.ksf_evangeline_play(), public.ksf_login(text, text, boolean),
                           public.ksf_join(text, text), public.ksf_guess(text, text, date, text),
                           public.ksf_mine(text, text), public.ksf_board()
  from public, anon, authenticated;
grant execute on function public.ksf_join(text, text),
                          public.ksf_guess(text, text, date, text),
                          public.ksf_mine(text, text),
                          public.ksf_board()
  to anon, authenticated;
