-- Chalet La Suisse · 002 helpers, triggers, row-level security, grants, realtime

-- ---------- private helpers (not exposed through the API) ----------
create or replace function private.my_staff() returns public.staff
language sql stable security definer set search_path = '' as $$
  select s.* from public.staff s where s.user_id = (select auth.uid()) and s.active
$$;
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.active and s.role in ('owner', 'admin'))
$$;
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.active)
$$;
create or replace function private.can_store(p_store text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.active
                 and (s.role in ('owner', 'admin') or s.store_id = p_store))
$$;
create or replace function private.has_role(p_roles public.staff_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.active and s.role = any (p_roles))
$$;
grant usage on schema private to authenticated, anon;
grant execute on all functions in schema private to authenticated, anon;

-- +591 + 8 digits starting with 6/7 (mobile), or null
create or replace function public.normalize_phone(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if d like '00%' then d := substr(d, 3); end if;
  if length(d) = 11 and d like '591%' then d := substr(d, 4); end if;
  if length(d) = 8 and left(d, 1) in ('6', '7') then return '+591' || d; end if;
  return null;
end $$;

-- ---------- customer stats ----------
create or replace function private.refresh_customer_stats() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cid uuid := coalesce(new.customer_id, old.customer_id);
begin
  if cid is null then return null; end if;
  update public.customers c set
    visits_count   = (select count(*) from public.reservations r where r.customer_id = cid and r.status in ('seated', 'completed')),
    no_show_count  = (select count(*) from public.reservations r where r.customer_id = cid and r.status = 'no_show'),
    total_preorder = (select coalesce(sum(r.preorder_subtotal), 0) from public.reservations r where r.customer_id = cid and r.status in ('seated', 'completed')),
    first_visit_at = (select min(r.starts_at) from public.reservations r where r.customer_id = cid and r.status in ('seated', 'completed')),
    last_visit_at  = (select max(r.starts_at) from public.reservations r where r.customer_id = cid and r.status in ('seated', 'completed'))
  where c.id = cid;
  return null;
end $$;
create trigger customer_stats after insert or update of status, customer_id on public.reservations
  for each row execute function private.refresh_customer_stats();

-- ---------- audit ----------
create or replace function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id text;
begin
  v_id := coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id', to_jsonb(new) ->> 'user_id', to_jsonb(old) ->> 'user_id',
                   (to_jsonb(new) ->> 'store_id') || ':' || (to_jsonb(new) ->> 'item_id'));
  if tg_table_name = 'reservations' and tg_op = 'UPDATE' then
    -- only audit meaningful reservation changes (jsonb so the check compiles for every table)
    if (to_jsonb(new) - array['updated_at','staff_notes','notes','occasion','preorder_subtotal'])
       = (to_jsonb(old) - array['updated_at','staff_notes','notes','occasion','preorder_subtotal']) then
      return null;
    end if;
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, data)
  values ((select auth.uid()), lower(tg_op), tg_table_name, v_id,
          jsonb_build_object('before', case when tg_op <> 'INSERT' then to_jsonb(old) end,
                             'after',  case when tg_op <> 'DELETE' then to_jsonb(new) end));
  return null;
end $$;
create trigger audit after insert or update or delete on public.stores for each row execute function private.audit();
create trigger audit after insert or update or delete on public.menu_items for each row execute function private.audit();
create trigger audit after insert or update or delete on public.store_item_availability for each row execute function private.audit();
create trigger audit after insert or update or delete on public.staff for each row execute function private.audit();
create trigger audit after update on public.reservations for each row execute function private.audit();

-- ---------- row-level security ----------
alter table public.stores enable row level security;
alter table public.menu_items enable row level security;
alter table public.store_item_availability enable row level security;
alter table public.staff enable row level security;
alter table public.customers enable row level security;
alter table public.cancel_reasons enable row level security;
alter table public.reservations enable row level security;
alter table public.reservation_items enable row level security;
alter table public.reservation_events enable row level security;
alter table public.audit_log enable row level security;

-- public catalogue data (no personal data)
create policy stores_read on public.stores for select to anon, authenticated using (true);
create policy menu_read on public.menu_items for select to anon, authenticated using (true);
create policy avail_read on public.store_item_availability for select to anon, authenticated using (true);
create policy reasons_read on public.cancel_reasons for select to anon, authenticated using (true);

create policy stores_insert on public.stores for insert to authenticated with check ((select private.is_admin()));
create policy stores_update on public.stores for update to authenticated
  using ((select private.is_admin()) or ((select private.has_role(array['manager']::public.staff_role[])) and (select private.can_store(id))))
  with check ((select private.is_admin()) or ((select private.has_role(array['manager']::public.staff_role[])) and (select private.can_store(id))));

create policy menu_write on public.menu_items for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy avail_write on public.store_item_availability for all to authenticated
  using ((select private.can_store(store_id)) and (select private.has_role(array['owner','admin','manager','host','kitchen']::public.staff_role[])))
  with check ((select private.can_store(store_id)) and (select private.has_role(array['owner','admin','manager','host','kitchen']::public.staff_role[])));

create policy staff_read on public.staff for select to authenticated using (
  user_id = (select auth.uid()) or (select private.is_admin())
  or ((select private.has_role(array['manager']::public.staff_role[])) and (select private.can_store(store_id))));

create policy customers_read on public.customers for select to authenticated
  using ((select private.has_role(array['owner','admin','manager','host']::public.staff_role[])));
create policy customers_update on public.customers for update to authenticated
  using ((select private.has_role(array['owner','admin','manager','host']::public.staff_role[])))
  with check ((select private.has_role(array['owner','admin','manager','host']::public.staff_role[])));

create policy res_read on public.reservations for select to authenticated using ((select private.can_store(store_id)));
create policy res_update on public.reservations for update to authenticated
  using ((select private.can_store(store_id)) and (select private.has_role(array['owner','admin','manager','host']::public.staff_role[])))
  with check ((select private.can_store(store_id)));
create policy items_read on public.reservation_items for select to authenticated
  using (exists (select 1 from public.reservations r where r.id = reservation_id and (select private.can_store(r.store_id))));
create policy events_read on public.reservation_events for select to authenticated
  using (exists (select 1 from public.reservations r where r.id = reservation_id and (select private.can_store(r.store_id))));
create policy audit_read on public.audit_log for select to authenticated using ((select private.is_admin()));

-- ---------- column-level grants ----------
revoke all on all tables in schema public from anon;
grant select on public.stores, public.menu_items, public.store_item_availability, public.cancel_reasons to anon;
revoke insert, update, delete on public.reservations, public.reservation_items, public.reservation_events, public.audit_log, public.staff from authenticated;
-- status, date/time, party, prices change only through RPCs
grant update (staff_notes, table_label, occasion, notes) on public.reservations to authenticated;
revoke update on public.customers from authenticated;
grant update (name, email, birthday, notes, tags, allergies, marketing_opt_in, opt_in_at, opt_in_source, blocked, preferred_store) on public.customers to authenticated;

-- ---------- realtime ----------
alter publication supabase_realtime add table public.reservations, public.reservation_events, public.stores, public.store_item_availability;
