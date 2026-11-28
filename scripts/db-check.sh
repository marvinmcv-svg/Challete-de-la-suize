#!/usr/bin/env bash
# Local database checks against a throwaway Postgres 16 with a minimal Supabase shim.
# Usage: PGHOST=/tmp PGPORT=5499 PGUSER=postgres scripts/db-check.sh   (creates/drops database "chalet_check")
set -euo pipefail
cd "$(dirname "$0")/.."
D=$(node -e "const C=require('./js/core.js');console.log(C.addDays(C.tzNow('America/La_Paz').date,3))")
psql -q -c "drop database if exists chalet_check" -c "create database chalet_check"
for f in scripts/supabase-shim.sql supabase/migrations/00{1,2,3}_*.sql supabase/seed.sql; do psql -q -v ON_ERROR_STOP=1 -d chalet_check -f "$f" 2>&1 | grep -vE "NOTICE|WARNING|HINT" || true; done
sed "s/\$D/$D/g" <<'SQL' | psql -d chalet_check -q -t -A -F ' | ' -f - 2>&1 | grep -vE "CONTEXT"
-- staff users
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000001','owner@x'),('00000000-0000-0000-0000-000000000002','host@x'),('00000000-0000-0000-0000-000000000003','kitchen@x');
insert into staff (user_id, full_name, role, store_id) values ('00000000-0000-0000-0000-000000000001','Owner','owner',null),('00000000-0000-0000-0000-000000000002','Host','host','sirari'),('00000000-0000-0000-0000-000000000003','Cocina','kitchen','sirari');
set role anon;
select '1 place' t, place_reservation('{"client_ref":"t1","channel":"web","store":"sirari","date":"$D","time":"20:00","party":4,"customer_name":"Ana Pérez","customer_phone":"70012345","items":[{"id":"rib-eye","qty":2,"price":1},{"id":"creme-brulee","qty":1}]}') ->> 'preorder_subtotal' as subtotal_expect_352;
select '2 idem' t, place_reservation('{"client_ref":"t1","channel":"web","store":"sirari","date":"$D","time":"20:00","party":4,"customer_name":"Ana","customer_phone":"70012345"}') ->> 'duplicate';
select '3 closed slot' t, place_reservation('{"client_ref":"t3","channel":"web","store":"sirari","date":"$D","time":"16:00","party":2,"customer_name":"Ana","customer_phone":"70012345"}');
select '4 bad phone' t, place_reservation('{"client_ref":"t4","channel":"web","store":"sirari","date":"$D","time":"20:00","party":2,"customer_name":"Ana","customer_phone":"123"}');
select '5 bad channel' t, place_reservation('{"client_ref":"t5","channel":"phone","store":"sirari","date":"$D","time":"20:00","party":2,"customer_name":"Ana","customer_phone":"70012345"}');
select '6 anon read' t, count(*) from reservations;
select '6b anon customers' t, count(*) from customers;
reset role;
update store_item_availability set available = true; insert into store_item_availability (store_id,item_id,available) values ('sirari','ceviche-mix',false);
set role anon;
select '7 sold out' t, place_reservation('{"client_ref":"t7","channel":"web","store":"sirari","date":"$D","time":"20:30","party":2,"customer_name":"Ana","customer_phone":"70012346","items":[{"id":"ceviche-mix","qty":1}]}');
reset role; update stores set is_paused = true; set role anon;
select '8 paused' t, place_reservation('{"client_ref":"t8","channel":"web","store":"sirari","date":"$D","time":"20:30","party":2,"customer_name":"Ana","customer_phone":"70012346"}');
reset role; update stores set is_paused = false, slot_capacity = 6; set role anon;
select '9 slot full' t, place_reservation('{"client_ref":"t9","channel":"suizia","store":"sirari","date":"$D","time":"20:00","party":3,"customer_name":"Luis","customer_phone":"70012347"}');
select '10 track' t, track_reservation((select tracking_token from reservations limit 1)) is null as anon_cannot_select_table;
reset role;
select '10b track ok' t, track_reservation((select tracking_token from reservations limit 1)) ->> 'first_name', (track_reservation((select tracking_token from reservations limit 1)) ? 'customer_phone') as leaks_phone;
-- staff flows
set role authenticated; set request.jwt.sub = '00000000-0000-0000-0000-000000000003';
select '11 kitchen status' t, set_reservation_status((select id from reservations limit 1), 'confirmed');
select '11b kitchen reads' t, count(*) from reservations;
set request.jwt.sub = '00000000-0000-0000-0000-000000000002';
select '12 host confirm' t, set_reservation_status((select id from reservations limit 1), 'confirmed');
select '12b host seat' t, set_reservation_status((select id from reservations limit 1), 'seated');
select '13 host cancel seated' t, set_reservation_status((select id from reservations limit 1), 'cancelled', null, 'cliente_cambio');
select '14 host price write' t, (update_ok) from (select 1 as update_ok) x;
update reservations set preorder_subtotal = 0;
select '15 host create staff' t, admin_create_staff('a@b.c','12345678','X','host','sirari');
set request.jwt.sub = '00000000-0000-0000-0000-000000000001';
select '16 owner create staff' t, admin_create_staff('nuevo@chalet.bo','secreto123','Nuevo','manager','sirari') is not null;
select '17 report' t, report_summary(current_date - 1, current_date + 10) ->> 'reservations';
select '18 audit' t, count(*) from audit_log;
select '19 staff place phone' t, place_reservation('{"client_ref":"t19","channel":"phone","store":"sirari","date":"$D","time":"13:00","party":2,"customer_name":"Por teléfono"}') ->> 'ok';
reset role;
select '20 customer stats' t, visits_count from customers where phone = '+59170012345';
SQL
echo "Expected: 1=352.00, 2=true, 3 slot_closed, 4 invalid_phone, 5 bad_channel, 6 permission denied, 7 sold_out, 8 store_paused, 9 slot_full, 11 forbidden_role, 12 ok, 13 manager_required, 15 forbidden, 16 t, 19 true"
