-- SpendTrack v170: record a settle-up payment (full or partial) from the app.
--   trip_owner_add_settlement(trip_id, from, to, amount, note)
--     Only the trip's owner can call it. The payment goes into the shared trip ledger only -- it is money
--     changing hands between friends, not a spend, so it never lands in daily_expenses. When the payer is a
--     friend on the trip, the row carries their member id, so the trip link shows it as paid by them and the
--     app reads it like any other friend row.
-- Safe to run more than once.

create or replace function public.trip_owner_add_settlement(
  p_trip_id uuid, p_from text, p_to text, p_amount numeric, p_note text default null)
returns public.trip_expenses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
  v_member_id uuid;
  v_from text := left(trim(coalesce(p_from, '')), 40);
  v_to text := left(trim(coalesce(p_to, '')), 40);
  v_note text := nullif(left(regexp_replace(trim(coalesce(p_note, '')), '[\[\]]', '', 'g'), 30), '');
  v_row public.trip_expenses;
begin
  select * into v_trip from public.trips where id = p_trip_id and owner_user_id = auth.uid();
  if not found then raise exception 'Only the trip owner can record this.'; end if;
  if v_from = '' or v_to = '' or lower(v_from) = lower(v_to) then raise exception 'Pick who paid whom.'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then raise exception 'Amount must be greater than zero.'; end if;

  select id into v_member_id from public.trip_members
   where trip_id = v_trip.id and lower(trim(display_name)) = lower(v_from)
   order by created_at limit 1;

  insert into public.trip_expenses (trip_id, member_id, added_by_name, amount, description, split_among)
  values (v_trip.id, v_member_id, v_from, p_amount,
          left('🤝 Settlement: ' || v_from || ' paid ' || v_to || ' [Settlement]' || coalesce(' · ' || v_note, ''), 80),
          jsonb_build_array(v_to))
  returning * into v_row;
  return v_row;
end $$;

revoke all on function public.trip_owner_add_settlement(uuid, text, text, numeric, text) from public, anon;
grant execute on function public.trip_owner_add_settlement(uuid, text, text, numeric, text) to authenticated;
