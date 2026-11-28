-- Chalet La Suisse · 003 RPCs
create or replace function private.status_rank(s public.reservation_status) returns int
language sql immutable set search_path = '' as $$
  select case s when 'pending' then 1 when 'confirmed' then 2 when 'seated' then 3 when 'completed' then 4 else 0 end
$$;

create or replace function private.new_code() returns text
language plpgsql set search_path = '' as $$
declare alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text;
begin
  loop
    c := 'CS-';
    for i in 1..5 loop c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    exit when not exists (select 1 from public.reservations r where r.code = c);
  end loop;
  return c;
end $$;

-- Is p_time on p_date inside a reservation window (last seating 30 min before close)?
create or replace function private.slot_ok(p_hours jsonb, p_date date, p_time time) returns boolean
language plpgsql immutable set search_path = '' as $$
declare w jsonb; s int; e int; t int := extract(hour from p_time) * 60 + extract(minute from p_time);
begin
  for w in select * from jsonb_array_elements(coalesce(p_hours -> extract(dow from p_date)::int::text, '[]'::jsonb)) loop
    s := split_part(w ->> 0, ':', 1)::int * 60 + split_part(w ->> 0, ':', 2)::int;
    e := split_part(w ->> 1, ':', 1)::int * 60 + split_part(w ->> 1, ':', 2)::int;
    if e = 0 then e := 1440; end if;
    if t >= s and t <= e - 30 then return true; end if;
  end loop;
  return false;
end $$;

-- ---------- place_reservation (anon + staff) ----------
create or replace function public.place_reservation(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.staff := private.my_staff();
  v_ref text := nullif(trim(payload ->> 'client_ref'), '');
  v_existing public.reservations;
  v_channel public.reservation_channel;
  v_store public.stores;
  v_phone text := public.normalize_phone(payload ->> 'customer_phone');
  v_name text := left(nullif(trim(payload ->> 'customer_name'), ''), 80);
  v_date date; v_time time; v_starts timestamptz;
  v_party int := least(greatest(coalesce((payload ->> 'party')::int, 0), 0), 200);
  v_kind public.reservation_kind := case when payload ->> 'kind' = 'evento' then 'evento' else 'reserva' end;
  v_now_local timestamp := (now() at time zone 'America/La_Paz');
  v_customer uuid; v_res public.reservations; v_sub numeric(10,2) := 0;
  it jsonb; m public.menu_items; v_qty int; v_booked int;
begin
  if v_ref is null or length(v_ref) > 120 then raise exception 'bad_request'; end if;
  select * into v_existing from public.reservations where client_ref = v_ref;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'code', v_existing.code, 'tracking_token', v_existing.tracking_token,
      'status', v_existing.status, 'preorder_subtotal', v_existing.preorder_subtotal);
  end if;

  begin v_channel := (payload ->> 'channel')::public.reservation_channel; exception when others then raise exception 'bad_channel'; end;
  if me.user_id is null and v_channel not in ('web', 'suizia') then raise exception 'bad_channel'; end if;

  select * into v_store from public.stores s where (s.id = payload ->> 'store' or s.name = payload ->> 'store') and s.active;
  if not found then raise exception 'unknown_store'; end if;
  if me.user_id is not null and me.role not in ('owner', 'admin') and me.store_id <> v_store.id then raise exception 'forbidden'; end if;

  if me.user_id is null then
    if v_store.is_paused and (v_store.paused_until is null or v_store.paused_until > now()) then raise exception 'store_paused'; end if;
    if not v_store.accepts_online then raise exception 'store_paused'; end if;
    if v_phone is null then raise exception 'invalid_phone'; end if;
  end if;
  if v_name is null or length(v_name) < 2 then raise exception 'missing_name'; end if;
  if v_party < 1 then raise exception 'bad_party'; end if;
  if v_party > v_store.max_party_online and me.user_id is null then v_kind := 'evento'; end if;

  begin v_date := (payload ->> 'date')::date; v_time := (payload ->> 'time')::time; exception when others then raise exception 'slot_closed'; end;
  if v_date is null or v_time is null then raise exception 'slot_closed'; end if;
  if not private.slot_ok(v_store.hours, v_date, v_time) then raise exception 'slot_closed'; end if;
  if me.user_id is null and (v_date + v_time) < v_now_local + make_interval(mins => v_store.lead_minutes) then raise exception 'slot_past'; end if;
  if me.user_id is null and v_date > (v_now_local::date + 90) then raise exception 'slot_closed'; end if;
  v_starts := (v_date + v_time) at time zone 'America/La_Paz';

  -- anti-abuse
  if me.user_id is null then
    if (select count(*) from public.reservations r where r.customer_phone = v_phone and r.created_at > now() - interval '10 minutes') >= 5 then raise exception 'rate_limited'; end if;
    if exists (select 1 from public.customers c where c.phone = v_phone and c.blocked) then raise exception 'customer_blocked'; end if;
  end if;

  -- capacity per slot (serialised per store/slot)
  if v_store.slot_capacity is not null then
    perform pg_advisory_xact_lock(hashtext(v_store.id || v_date::text || v_time::text));
    select coalesce(sum(r.party), 0) into v_booked from public.reservations r
      where r.store_id = v_store.id and r.res_date = v_date and r.res_time = v_time and r.status not in ('cancelled', 'no_show');
    if v_booked + v_party > v_store.slot_capacity then raise exception 'slot_full'; end if;
  end if;

  -- validate items before writing anything (priced from menu_items, never from the client)
  if jsonb_typeof(payload -> 'items') = 'array' then
    if jsonb_array_length(payload -> 'items') > 30 then raise exception 'too_many_items'; end if;
    for it in select * from jsonb_array_elements(payload -> 'items') loop
      select * into m from public.menu_items where id = it ->> 'id' and active;
      if not found then raise exception 'unknown_item:%', it ->> 'id'; end if;
      if exists (select 1 from public.store_item_availability a where a.store_id = v_store.id and a.item_id = m.id and not a.available) then
        raise exception 'sold_out:%', m.name;
      end if;
    end loop;
  end if;

  if v_phone is not null then
    insert into public.customers (phone, name, preferred_store) values (v_phone, v_name, v_store.id)
    on conflict (phone) do update set name = coalesce(excluded.name, public.customers.name), preferred_store = excluded.preferred_store
    returning id into v_customer;
  end if;

  insert into public.reservations (code, client_ref, store_id, customer_id, channel, kind, res_date, res_time, starts_at, party, occasion,
    customer_name, customer_phone, notes, created_by, possible_duplicate)
  values (private.new_code(), v_ref, v_store.id, v_customer, v_channel, v_kind, v_date, v_time, v_starts, v_party,
    left(nullif(trim(payload ->> 'occasion'), ''), 60), v_name, v_phone, left(nullif(trim(payload ->> 'notes'), ''), 500), me.user_id,
    exists (select 1 from public.reservations r where r.customer_phone = v_phone and r.res_date = v_date and r.status not in ('cancelled', 'no_show')))
  returning * into v_res;

  if jsonb_typeof(payload -> 'items') = 'array' then
    for it in select * from jsonb_array_elements(payload -> 'items') loop
      select * into m from public.menu_items where id = it ->> 'id';
      v_qty := least(greatest(coalesce((it ->> 'qty')::int, 1), 1), 50);
      insert into public.reservation_items (reservation_id, item_id, name, unit_price, qty, line_total)
      values (v_res.id, m.id, m.name, m.price, v_qty, m.price * v_qty);
      v_sub := v_sub + m.price * v_qty;
    end loop;
    update public.reservations set preorder_subtotal = v_sub where id = v_res.id;
  end if;

  insert into public.reservation_events (reservation_id, status, note, actor) values (v_res.id, 'pending', 'Creada por ' || v_channel, me.user_id);

  return jsonb_build_object('ok', true, 'code', v_res.code, 'tracking_token', v_res.tracking_token, 'status', 'pending',
    'preorder_subtotal', v_sub, 'store', v_store.name, 'store_whatsapp', v_store.whatsapp, 'kind', v_kind,
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'line_total', i.line_total)) from public.reservation_items i where i.reservation_id = v_res.id), '[]'));
end $$;

-- ---------- track_reservation (public; no phone, no notes) ----------
create or replace function public.track_reservation(token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'code', r.code, 'status', r.status, 'kind', r.kind, 'date', r.res_date, 'time', to_char(r.res_time, 'HH24:MI'), 'party', r.party,
    'first_name', split_part(r.customer_name, ' ', 1), 'occasion', r.occasion, 'created_at', r.created_at,
    'preorder_subtotal', r.preorder_subtotal,
    'cancel_reason', (select c.label from public.cancel_reasons c where c.code = r.cancel_reason),
    'store', jsonb_build_object('name', s.name, 'whatsapp', s.whatsapp, 'address', s.address),
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty)) from public.reservation_items i where i.reservation_id = r.id), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('status', e.status, 'at', e.created_at) order by e.created_at) from public.reservation_events e where e.reservation_id = r.id), '[]'))
  from public.reservations r join public.stores s on s.id = r.store_id
  where r.tracking_token = token
$$;

-- ---------- set_reservation_status (staff) ----------
create or replace function public.set_reservation_status(p_id uuid, p_status public.reservation_status, p_note text default null, p_cancel_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); r public.reservations; reason public.cancel_reasons; mgr boolean;
begin
  if me.user_id is null then raise exception 'forbidden'; end if;
  select * into r from public.reservations where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if not private.can_store(r.store_id) then raise exception 'forbidden'; end if;
  mgr := me.role in ('owner', 'admin', 'manager');
  if me.role = 'kitchen' then raise exception 'forbidden_role'; end if;
  if r.status = p_status then return jsonb_build_object('ok', true, 'status', r.status); end if;
  if r.status in ('completed', 'cancelled', 'no_show') and not mgr then raise exception 'manager_required'; end if;
  if p_status = 'cancelled' then
    select * into reason from public.cancel_reasons where code = p_cancel_reason;
    if not found then raise exception 'cancel_reason_required'; end if;
    if reason.needs_note and coalesce(trim(p_note), '') = '' then raise exception 'note_required'; end if;
    if r.status = 'seated' and not mgr then raise exception 'manager_required'; end if;
  end if;
  if p_status <> 'cancelled' and p_status <> 'no_show' and private.status_rank(p_status) < private.status_rank(r.status) and not mgr then
    raise exception 'manager_required';
  end if;
  update public.reservations set status = p_status,
    cancel_reason = case when p_status = 'cancelled' then p_cancel_reason else cancel_reason end,
    confirmed_at = case when p_status = 'confirmed' and confirmed_at is null then now() else confirmed_at end,
    seated_at = case when p_status = 'seated' and seated_at is null then now() else seated_at end,
    completed_at = case when p_status = 'completed' and completed_at is null then now() else completed_at end,
    cancelled_at = case when p_status in ('cancelled', 'no_show') and cancelled_at is null then now() else cancelled_at end
  where id = p_id;
  insert into public.reservation_events (reservation_id, status, note, actor) values (p_id, p_status, left(p_note, 300), me.user_id);
  return jsonb_build_object('ok', true, 'status', p_status);
end $$;

-- ---------- staff administration ----------
create or replace function public.admin_create_staff(p_email text, p_password text, p_full_name text, p_role public.staff_role, p_store text default null, p_phone text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); uid uuid := gen_random_uuid();
begin
  if me.role is null or me.role not in ('owner', 'admin') then raise exception 'forbidden'; end if;
  if p_role = 'owner' and me.role <> 'owner' then raise exception 'owner_required'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'weak_password'; end if;
  if exists (select 1 from auth.users u where lower(u.email) = lower(p_email)) then raise exception 'email_taken'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', lower(p_email), extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_full_name), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', lower(p_email)), 'email', now(), now(), now());
  insert into public.staff (user_id, full_name, email, phone, role, store_id) values (uid, p_full_name, lower(p_email), p_phone, p_role, p_store);
  return uid;
end $$;

create or replace function public.admin_update_staff(p_user uuid, p_role public.staff_role, p_store text, p_active boolean, p_full_name text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); target public.staff;
begin
  if me.role is null or me.role not in ('owner', 'admin') then raise exception 'forbidden'; end if;
  select * into target from public.staff where user_id = p_user;
  if not found then raise exception 'not_found'; end if;
  if (target.role = 'owner' or p_role = 'owner') and me.role <> 'owner' then raise exception 'owner_required'; end if;
  if p_user = me.user_id and (p_role <> me.role or not p_active) then raise exception 'cannot_demote_self'; end if;
  update public.staff set role = p_role, store_id = p_store, active = p_active, full_name = coalesce(p_full_name, full_name) where user_id = p_user;
end $$;

create or replace function public.admin_set_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); target public.staff;
begin
  if me.role is null or me.role not in ('owner', 'admin') then raise exception 'forbidden'; end if;
  select * into target from public.staff where user_id = p_user;
  if target.role = 'owner' and me.role <> 'owner' then raise exception 'owner_required'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'weak_password'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
end $$;

-- ---------- reports ----------
create or replace function public.report_summary(p_from date, p_to date, p_store text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); v_store text := p_store;
begin
  if me.user_id is null or me.role = 'kitchen' then raise exception 'forbidden'; end if;
  if me.role not in ('owner', 'admin') then v_store := me.store_id; end if;
  return (
    with r as (select * from public.reservations x where x.res_date between p_from and p_to and (v_store is null or x.store_id = v_store))
    select jsonb_build_object(
      'reservations', (select count(*) from r),
      'covers', (select coalesce(sum(party), 0) from r where status in ('seated', 'completed')),
      'expected_covers', (select coalesce(sum(party), 0) from r where status not in ('cancelled', 'no_show')),
      'avg_party', (select round(avg(party), 1) from r where status not in ('cancelled', 'no_show')),
      'cancelled', (select count(*) from r where status = 'cancelled'),
      'no_show', (select count(*) from r where status = 'no_show'),
      'no_show_pct', (select round(100.0 * count(*) filter (where status = 'no_show') / nullif(count(*) filter (where status in ('seated', 'completed', 'no_show')), 0), 1) from r),
      'preorder_total', (select coalesce(sum(preorder_subtotal), 0) from r where status in ('seated', 'completed')),
      'new_customers', (select count(*) from public.customers c where (c.created_at at time zone 'America/La_Paz')::date between p_from and p_to),
      'avg_confirm_min', (select round(avg(extract(epoch from (confirmed_at - created_at)) / 60)::numeric, 1) from r where confirmed_at is not null),
      'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', d, 'reservations', n, 'covers', c) order by d) from (select res_date d, count(*) n, sum(party) c from r where status not in ('cancelled', 'no_show') group by 1) t), '[]'),
      'by_hour', coalesce((select jsonb_agg(jsonb_build_object('hour', h, 'reservations', n) order by h) from (select extract(hour from res_time)::int h, count(*) n from r where status not in ('cancelled', 'no_show') group by 1) t), '[]'),
      'by_channel', coalesce((select jsonb_agg(jsonb_build_object('channel', ch, 'reservations', n)) from (select channel ch, count(*) n from r group by 1) t), '[]'),
      'by_kind', coalesce((select jsonb_agg(jsonb_build_object('kind', k, 'reservations', n)) from (select kind k, count(*) n from r group by 1) t), '[]'),
      'by_weekday', coalesce((select jsonb_agg(jsonb_build_object('dow', w, 'covers', c) order by w) from (select extract(dow from res_date)::int w, sum(party) c from r where status not in ('cancelled', 'no_show') group by 1) t), '[]'),
      'top_items', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'qty', q) order by q desc) from (select i.name, sum(i.qty) q from public.reservation_items i join r on r.id = i.reservation_id group by 1 order by 2 desc limit 15) t), '[]'),
      'cancel_reasons', coalesce((select jsonb_agg(jsonb_build_object('reason', c.label, 'n', n)) from (select cancel_reason, count(*) n from r where cancel_reason is not null group by 1) t join public.cancel_reasons c on c.code = t.cancel_reason), '[]')
    ));
end $$;

-- ---------- grants ----------
revoke execute on all functions in schema public from anon, public;
grant execute on function public.place_reservation(jsonb), public.track_reservation(uuid), public.normalize_phone(text) to anon, authenticated;
grant execute on function public.set_reservation_status(uuid, public.reservation_status, text, text), public.admin_create_staff(text, text, text, public.staff_role, text, text),
  public.admin_update_staff(uuid, public.staff_role, text, boolean, text), public.admin_set_password(uuid, text), public.report_summary(date, date, text) to authenticated;
