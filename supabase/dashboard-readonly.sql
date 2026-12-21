-- Trattoria 57 DASHBOARD: a read-only login.  Safe to run more than once.
--
-- What this does:
--   * Lets the logins you list below READ the restaurant's figures through a read-only window (t57_dash_docs).
--   * That window leaves out staff PINs, payment notes, booking notes, the other guests' details on a booking,
--     allergies and staff notes on guest profiles, and training data.
--   * For the Customers screen it shows: the name and phone on takeaway orders, the lead guest's name, phone and
--     email on bookings, and the guest profiles (👤 Guest profiles in the till) without allergies or notes.
--   * Dashboard logins can never save, change or delete anything. That holds even if lockdown.sql is run
--     again later (re-running lockdown.sql adds every login to the restaurant list; the "no write" rules
--     below still stop the dashboard ones).
--   * If lockdown.sql is ever re-run, dashboard logins could then also read the full table (still never write).
--     Running this file again afterwards doesn't undo that; tell Claude and it'll give you a one-line fix.
--   * It does NOT change the till, the tablets, the QR menu or any existing login.
--   * Devices screen: it can also read the printer lights, the till computer's check-in (time and name only)
--     and the tablets' check-ins. If you ran an older copy of this file, run this one again once.
--
-- BEFORE running this:
--   1. Supabase → Authentication → Users → "Add user" → "Create new user".
--      Use a NEW email just for the dashboard (e.g. dashboard@yourdomain) and a strong password.
--      Tick "Auto Confirm User", then Create.
--   2. In the line marked  >>> EMAIL <<<  below, replace dashboard@example.com with that email.
-- THEN paste ALL of this into Supabase → SQL Editor → New query → Run.

-- 1. Which logins are dashboard (read-only) logins. Nobody can read this list from outside.
create table if not exists public.t57_dash_logins (email text primary key);
alter table public.t57_dash_logins enable row level security;
revoke all on public.t57_dash_logins from anon, authenticated;
insert into public.t57_dash_logins (email)
  values (lower('dashboard@example.com'))          -- >>> EMAIL <<<
  on conflict do nothing;

create or replace function public.t57_dash_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.t57_dash_logins where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke execute on function public.t57_dash_ok() from public, anon;
grant execute on function public.t57_dash_ok() to authenticated;

-- 2. Dashboard logins can't write, ever. These rules only say "no" to dashboard logins;
--    every other login works exactly as before.
drop policy if exists "t57 dash no insert" on public.t57_docs;
drop policy if exists "t57 dash no update" on public.t57_docs;
drop policy if exists "t57 dash no delete" on public.t57_docs;
create policy "t57 dash no insert" on public.t57_docs as restrictive for insert to authenticated
  with check (not (select public.t57_dash_ok()));
create policy "t57 dash no update" on public.t57_docs as restrictive for update to authenticated
  using (not (select public.t57_dash_ok())) with check (not (select public.t57_dash_ok()));
create policy "t57 dash no delete" on public.t57_docs as restrictive for delete to authenticated
  using (not (select public.t57_dash_ok()));

-- 3. Bookings, slimmed: status, party size, how many guests were named, and only the lead guest's name, phone and email.
create or replace function public.t57_dash_bk(b jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(b) = 'object' then
    jsonb_strip_nulls(jsonb_build_object(
      'status', b -> 'status', 'size', b -> 'size', 'walkin', b -> 'walkin', 'time', b -> 'time',
      'table', b -> 'table', 'paidAt', b -> 'paidAt', 'label', b -> 'label',
      'named', (select count(*) from jsonb_array_elements(case when jsonb_typeof(b -> 'guests') = 'array' then b -> 'guests' else '[]'::jsonb end) g
                where coalesce(btrim(g ->> 'name'), '') <> ''),
      'g0', left(md5(coalesce(b -> 'guests' -> 0 ->> 'name', '')), 8),
      -- the lead guest's contact details, for the Customers screen (who booked, and how often)
      'nm', left(b -> 'guests' -> 0 ->> 'name', 60), 'ph', left(b -> 'guests' -> 0 ->> 'phone', 30),
      'em', left(b ->> 'email', 80)))
  else b end;
$$;
create or replace function public.t57_dash_plan(d jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(k, case
      when k = 'bookings' and jsonb_typeof(v) = 'object' then
        coalesce((select jsonb_object_agg(bk, public.t57_dash_bk(bv)) from jsonb_each(v) as e(bk, bv)), '{}'::jsonb)
      when k = 'done' and jsonb_typeof(v) = 'array' then
        coalesce((select jsonb_agg(public.t57_dash_bk(x)) from jsonb_array_elements(v) x), '[]'::jsonb)
      else public.t57_dash_bk(v) end), '{}'::jsonb)
  from jsonb_each(d) as e(k, v)
  where k in ('bookings', 'done') or k like 'b:%' or k like 'q:%' or k like 'd:%';
$$;

-- 4. The read-only window the dashboard reads from. Only SELECT is allowed on it.
create or replace view public.t57_dash_docs with (security_barrier = true) as
  select coll, id,
    case coll
      when 'tickets' then data - 'payNote'
      when 'staff'   then jsonb_build_object('name', data -> 'name')
      when 'plan23'  then public.t57_dash_plan(data)
      -- the till computer: only when it last checked in, its name and when it shut down (not its network addresses)
      when 'hub'     then jsonb_strip_nulls(jsonb_build_object('at', data -> 'at', 'off', data -> 'off', 'name', data -> 'name'))
      when 'guests'  then data - 'allergy' - 'notes'
      else data end as data,
    updated_at,
    data ->> 'date' as day          -- lets the dashboard ask for a date range using the till's date index
  from public.t57_docs
  where (coll in ('tickets', 'plan23', 'staff', 'shifts', 'guests', 'printers', 'devices')
         or (coll = 'settings' and id = 'menu') or (coll = 'hub' and id = 'main'))
    and ((select public.t57_dash_ok()) or (select public.t57_ok()));
revoke all on public.t57_dash_docs from public, anon, authenticated;
grant select on public.t57_dash_docs to authenticated;

select 'Dashboard read-only login ready ✓ — dashboard logins: ' || (select string_agg(email, ', ') from public.t57_dash_logins) as result;
