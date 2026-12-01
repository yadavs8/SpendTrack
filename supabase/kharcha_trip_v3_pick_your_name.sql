-- SpendTrack v163: "Who are you?" on the trip link.
-- Friends tap their name instead of typing it. Two functions, both reached only through a valid, enabled invite link:
--   trip_member_names(token)  -> the names on the trip (no tokens, no UPI IDs), for the name buttons
--   trip_join_as(token, name) -> enter as that name: an existing member is returned (so a friend can come back on a
--                                new phone), a new name is added with the same checks as trip_join.
-- Anyone holding the link can pick any listed name, like a shared Splitwise group; the link is the group's secret.
-- trip_join is unchanged, so older copies of the page keep working. Safe to run more than once.

create or replace function public.trip_member_names(p_invite_token text)
returns table (member_name text, joined_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select m.display_name, m.created_at
  from public.trip_members m join public.trips t on t.id = m.trip_id
  where t.invite_token = p_invite_token and t.invite_enabled
  order by lower(m.display_name);
$$;

create or replace function public.trip_join_as(p_invite_token text, p_display_name text)
returns table (trip_id uuid, trip_name text, member_id uuid, guest_token text, display_name text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_trip public.trips;
  v_member public.trip_members;
  v_name text := btrim(coalesce(p_display_name, ''));
  v_low text := lower(btrim(coalesce(p_display_name, '')));
begin
  select * into v_trip from public.trips where invite_token = p_invite_token and invite_enabled limit 1;
  if v_trip.id is null then raise exception 'This trip link is not active.'; end if;
  if v_name = '' then raise exception 'A name is required to join.'; end if;
  if length(v_name) > 40 then raise exception 'That name is too long.'; end if;
  if v_low = 'me' or v_low like 'me (%' or v_low = lower(btrim(coalesce(v_trip.owner_name, ''))) then
    raise exception 'That name is the trip organiser''s. Please use your own name.';
  end if;

  -- an existing friend: hand back their membership (same spends, same balance) on this device too
  select * into v_member from public.trip_members m
    where m.trip_id = v_trip.id and lower(btrim(m.display_name)) = v_low
    order by m.created_at limit 1;

  if v_member.id is null then
    if (select count(*) from public.trip_members m where m.trip_id = v_trip.id) >= 60 then
      raise exception 'This trip is full.';
    end if;
    insert into public.trip_members (trip_id, display_name, guest_token)
      values (v_trip.id, v_name, encode(gen_random_bytes(18), 'hex'))
      returning * into v_member;
  end if;

  return query select v_trip.id, v_trip.name, v_member.id, v_member.guest_token, v_member.display_name;
end $$;

revoke all on function public.trip_member_names(text) from public;
revoke all on function public.trip_join_as(text, text) from public;
grant execute on function public.trip_member_names(text) to anon, authenticated;
grant execute on function public.trip_join_as(text, text) to anon, authenticated;
