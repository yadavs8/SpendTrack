-- SpendTrack v164: edit a spend on a shared trip.
--   trip_update_my_expense(token, guest_token, id, amount, description, spent_at, split_among)
--   trip_delete_my_expense(token, guest_token, id)
--     A friend on the trip link can change or remove only the spends they added themselves (matched by their
--     private guest token, never by name), with the same checks as trip_add_expense. Settle-up rows are left alone.
--   "owner updates any trip expense on own trip": the organiser can correct any spend on their own trip from the
--     app (they could already delete them).
-- Safe to run more than once.

create or replace function public.trip_update_my_expense(
  p_invite_token text, p_guest_token text, p_expense_id uuid,
  p_amount numeric, p_description text, p_spent_at timestamptz default null, p_split_among jsonb default null)
returns public.trip_expenses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
  v_member public.trip_members;
  v_expense public.trip_expenses;
begin
  select * into v_trip from public.trips where invite_token = p_invite_token;
  if not found or not v_trip.invite_enabled then raise exception 'This trip link is not active.'; end if;
  if not v_trip.allow_guest_adds then raise exception 'Changing expenses is currently turned off for this trip.'; end if;
  select * into v_member from public.trip_members where trip_id = v_trip.id and guest_token = p_guest_token;
  if not found then raise exception 'Join the trip first.'; end if;

  select * into v_expense from public.trip_expenses where id = p_expense_id and trip_id = v_trip.id;
  if not found then raise exception 'That expense is no longer on the trip.'; end if;
  if v_expense.member_id is distinct from v_member.id then raise exception 'You can only change expenses you added.'; end if;
  if v_expense.description ilike '%[settlement]%' or v_expense.description ilike '%settlement:%' then
    raise exception 'A settle-up payment cannot be edited.';
  end if;

  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then raise exception 'Amount must be greater than zero.'; end if;
  if p_description is null or length(trim(p_description)) = 0 then raise exception 'Add a description.'; end if;
  if p_description ilike '%[settlement]%' then raise exception 'That description is not allowed.'; end if;
  if p_spent_at is not null and (p_spent_at < timestamptz '2000-01-01' or p_spent_at > now() + interval '7 days') then
    raise exception 'That date does not look right.';
  end if;
  if p_split_among is not null and (jsonb_typeof(p_split_among) <> 'array' or jsonb_array_length(p_split_among) > 60
      or exists (select 1 from jsonb_array_elements(p_split_among) x where jsonb_typeof(x) <> 'string' or char_length(x #>> '{}') > 40)) then
    raise exception 'The split list is not valid.';
  end if;

  update public.trip_expenses
     set amount = p_amount,
         description = left(trim(p_description), 80),
         spent_at = coalesce(p_spent_at, spent_at),
         split_among = case when p_split_among is not null and jsonb_array_length(p_split_among) = 0 then null else p_split_among end
   where id = v_expense.id
   returning * into v_expense;
  return v_expense;
end $$;

create or replace function public.trip_delete_my_expense(p_invite_token text, p_guest_token text, p_expense_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
  v_member public.trip_members;
  v_expense public.trip_expenses;
begin
  select * into v_trip from public.trips where invite_token = p_invite_token;
  if not found or not v_trip.invite_enabled then raise exception 'This trip link is not active.'; end if;
  select * into v_member from public.trip_members where trip_id = v_trip.id and guest_token = p_guest_token;
  if not found then raise exception 'Join the trip first.'; end if;
  select * into v_expense from public.trip_expenses where id = p_expense_id and trip_id = v_trip.id;
  if not found then return false; end if;
  if v_expense.member_id is distinct from v_member.id then raise exception 'You can only delete expenses you added.'; end if;
  delete from public.trip_expenses where id = v_expense.id;
  return true;
end $$;

revoke all on function public.trip_update_my_expense(text, text, uuid, numeric, text, timestamptz, jsonb) from public;
revoke all on function public.trip_delete_my_expense(text, text, uuid) from public;
grant execute on function public.trip_update_my_expense(text, text, uuid, numeric, text, timestamptz, jsonb) to anon, authenticated;
grant execute on function public.trip_delete_my_expense(text, text, uuid) to anon, authenticated;

drop policy if exists "owner updates any trip expense on own trip" on public.trip_expenses;
create policy "owner updates any trip expense on own trip" on public.trip_expenses
  for update to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_expenses.trip_id and t.owner_user_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_expenses.trip_id and t.owner_user_id = (select auth.uid())));
