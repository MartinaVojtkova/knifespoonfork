-- Avatars for the guessing game: each player picks a science vegetable.
-- The key names a drawing in app.js (AVATARS); unknown or empty keys fall back to a default there.

alter table public.players add column if not exists avatar text check (avatar ~ '^[a-z]{1,20}$');
update public.players set avatar = 'evangeline' where pin_hash is null and lower(name) = 'evangeline';

-- Join now takes the avatar picked in the join form. It is only used for a new
-- player; logging back in on another device keeps the avatar you have.
drop function if exists public.ksf_join(text, text);
create or replace function public.ksf_join(p_name text, p_pin text, p_avatar text default null) returns json
language plpgsql security definer set search_path = public as $$
declare l record; av text;
begin
  select * into l from ksf_login(p_name, p_pin, true);
  if l.id is null then return json_build_object('ok', false, 'error', l.err); end if;
  update players set avatar = p_avatar
   where id = l.id and avatar is null and p_avatar ~ '^[a-z]{1,20}$' and p_avatar <> 'evangeline';
  select avatar into av from players where id = l.id;
  return json_build_object('ok', true, 'name', l.name, 'avatar', av);
end $$;

create or replace function public.ksf_set_avatar(p_name text, p_pin text, p_avatar text) returns json
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select * into l from ksf_login(p_name, p_pin, false);
  if l.id is null then return json_build_object('ok', false, 'error', l.err); end if;
  if p_avatar is null or p_avatar !~ '^[a-z]{1,20}$' or p_avatar = 'evangeline' then
    return json_build_object('ok', false, 'error', 'Unknown avatar.');
  end if;
  update players set avatar = p_avatar where id = l.id;
  return json_build_object('ok', true);
end $$;

create or replace function public.ksf_mine(p_name text, p_pin text) returns json
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select * into l from ksf_login(p_name, p_pin, false);
  if l.id is null then return json_build_object('ok', false, 'error', l.err); end if;
  return json_build_object('ok', true, 'name', l.name,
    'avatar', (select avatar from players where id = l.id),
    'guesses', coalesce((
      select json_agg(json_build_object('day', g.day, 'ord', g.ord) order by g.day)
      from guesses g where g.player_id = l.id and g.day >= ksf_now()::date), '[]'::json));
end $$;

-- the board gains an avatar column, so it has to be recreated
drop function if exists public.ksf_board();
create function public.ksf_board() returns table (day date, name text, ord text, bot boolean, avatar text)
language plpgsql security definer set search_path = public as $$
begin
  perform ksf_evangeline_play();
  return query
    select g.day, p.name,
           case when p.pin_hash is null or ksf_revealed(g.day) then g.ord end,
           p.pin_hash is null,
           p.avatar
      from guesses g join players p on p.id = g.player_id
     order by g.day, g.created_at;
end $$;

revoke execute on function public.ksf_join(text, text, text), public.ksf_set_avatar(text, text, text),
                           public.ksf_board()
  from public, anon, authenticated;
grant execute on function public.ksf_join(text, text, text), public.ksf_set_avatar(text, text, text),
                          public.ksf_board()
  to anon, authenticated;
