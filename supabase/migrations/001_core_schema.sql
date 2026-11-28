-- Chalet La Suisse · 001 core schema (reservations + optional dish pre-selection)
-- Timezone America/La_Paz, currency Bs. Ids match js/data.js.
create extension if not exists pgcrypto;
create schema if not exists private;

create type public.staff_role as enum ('owner', 'admin', 'manager', 'host', 'kitchen');
create type public.reservation_status as enum ('pending', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show');
create type public.reservation_channel as enum ('web', 'suizia', 'whatsapp', 'phone', 'walk_in');
create type public.reservation_kind as enum ('reserva', 'evento');

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- Stores (one today: Sirari). hours = {"0":[["12:00","14:30"],["18:30","23:00"]], ...} (0 = Sunday)
create table public.stores (
  id text primary key,
  name text not null unique,
  whatsapp text not null,
  phone text,
  address text,
  hours jsonb not null,
  is_paused boolean not null default false,
  pause_reason text,
  paused_until timestamptz,
  accepts_online boolean not null default true,
  max_party_online int not null default 20 check (max_party_online between 1 and 200),
  slot_capacity int check (slot_capacity is null or slot_capacity > 0),   -- covers per 30-min slot; null = no limit
  lead_minutes int not null default 30 check (lead_minutes >= 0),
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.menu_items (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('main', 'dessert', 'drink', 'side')),
  category text not null,
  size text,
  description text,
  description_en text,
  price numeric(10,2) not null check (price >= 0),
  veg boolean not null default false,
  active boolean not null default true,
  sort int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.store_item_availability (
  store_id text not null references public.stores(id) on delete cascade,
  item_id text not null references public.menu_items(id) on delete cascade,
  available boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (store_id, item_id)
);
create index on public.store_item_availability (item_id);

create table public.staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  role public.staff_role not null,
  store_id text references public.stores(id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint staff_store_required check (role in ('owner', 'admin') or store_id is not null)
);
create index on public.staff (store_id);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,          -- +591XXXXXXXX
  name text,
  email text,
  birthday date,
  notes text,
  tags text[] not null default '{}',
  allergies text,
  marketing_opt_in boolean not null default false,
  opt_in_at timestamptz,
  opt_in_source text,
  blocked boolean not null default false,
  preferred_store text references public.stores(id),
  visits_count int not null default 0,
  no_show_count int not null default 0,
  total_preorder numeric(12,2) not null default 0,
  first_visit_at timestamptz,
  last_visit_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_name_fts on public.customers using gin (to_tsvector('simple', coalesce(name, '')));
create index on public.customers (last_visit_at desc);
create index on public.customers (preferred_store);

create table public.cancel_reasons (
  code text primary key,
  label text not null,
  needs_note boolean not null default false,
  sort int not null default 0
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                       -- CS-ABCDE (shown to the guest)
  client_ref text not null unique,                 -- idempotency
  tracking_token uuid not null unique default gen_random_uuid(),
  store_id text not null references public.stores(id),
  customer_id uuid references public.customers(id),
  channel public.reservation_channel not null,
  kind public.reservation_kind not null default 'reserva',
  status public.reservation_status not null default 'pending',
  res_date date not null,
  res_time time not null,
  starts_at timestamptz not null,
  party int not null check (party between 1 and 200),
  occasion text,
  customer_name text not null,
  customer_phone text,
  notes text,
  staff_notes text,
  table_label text,
  preorder_subtotal numeric(10,2) not null default 0,
  possible_duplicate boolean not null default false,
  cancel_reason text references public.cancel_reasons(code),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz, seated_at timestamptz, completed_at timestamptz, cancelled_at timestamptz
);
create index on public.reservations (store_id, res_date, status);
create index on public.reservations (starts_at);
create index on public.reservations (customer_id, created_at desc);
create index on public.reservations (customer_phone, created_at desc);
create index on public.reservations (cancel_reason);

create table public.reservation_items (
  id bigint generated always as identity primary key,
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  item_id text not null references public.menu_items(id),
  name text not null,
  unit_price numeric(10,2) not null,
  qty int not null check (qty between 1 and 50),
  line_total numeric(10,2) not null,
  notes text
);
create index on public.reservation_items (reservation_id);
create index on public.reservation_items (item_id);

create table public.reservation_events (
  id bigint generated always as identity primary key,
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  status public.reservation_status not null,
  note text,
  actor uuid,
  created_at timestamptz not null default now()
);
create index on public.reservation_events (reservation_id, created_at);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  entity text not null,
  entity_id text,
  data jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (created_at desc);
create index on public.audit_log (entity, entity_id);

create trigger touch before update on public.stores for each row execute function public.touch_updated_at();
create trigger touch before update on public.menu_items for each row execute function public.touch_updated_at();
create trigger touch before update on public.customers for each row execute function public.touch_updated_at();
create trigger touch before update on public.reservations for each row execute function public.touch_updated_at();

insert into public.cancel_reasons (code, label, needs_note, sort) values
  ('cliente_cambio', 'El cliente cambió de planes', false, 1),
  ('no_responde', 'El cliente no responde', false, 2),
  ('duplicada', 'Reserva duplicada', false, 3),
  ('falsa', 'Reserva falsa o broma', false, 4),
  ('sin_mesa', 'Sin mesa disponible', false, 5),
  ('cerrado', 'Restaurante cerrado / evento privado', false, 6),
  ('error_toma', 'Error al tomar la reserva', false, 7),
  ('reprogramada', 'Reprogramada (se creó otra)', false, 8),
  ('otro', 'Otro motivo', true, 99);
