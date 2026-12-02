begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(18);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'customer-a@test.sabzi', crypt('secret123', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"full_name":"Customer A","phone":"9876543210"}', now(), now()
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'customer-b@test.sabzi', crypt('secret123', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"full_name":"Customer B","phone":"9876543211"}', now(), now()
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rider@test.sabzi', crypt('secret123', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"full_name":"Rider One","phone":"9876543212"}', now(), now()
  ),
  (
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'owner@test.sabzi', crypt('secret123', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"full_name":"Store Owner","phone":"9876543213"}', now(), now()
  );

update public.profiles set role = 'delivery' where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
update public.profiles set role = 'admin' where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

insert into public.delivery_employees (id, name, phone, vehicle, is_active, is_on_duty)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Rider One', '9876543212', 'Bike', true, true);

insert into public.delivery_compensation (employee_id, pay_model, pay_rate)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'per_delivery', 60);

insert into public.expenses (expense_date, category, description, amount)
values (current_date, 'packaging', 'Test bags', 250);

insert into public.categories (slug, name, hindi_name, image)
values ('test-category', 'Test category', 'परीक्षण', '/images/tomato.jpg');

insert into public.orders (
  id, order_number, customer_id, address_snapshot, customer_name, customer_phone,
  subtotal, delivery_fee, total, payment_method, payment_status, status, assigned_employee_id
)
values
  (
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'SBZ-2026-9001',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '{"line1":"1 Test Street","city":"Pune","pincode":"411052"}',
    'Customer A', '9876543210', 100, 19, 119, 'cod', 'pending', 'assigned',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  ),
  (
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'SBZ-2026-9002',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    '{"line1":"2 Test Street","city":"Pune","pincode":"411052"}',
    'Customer B', '9876543211', 80, 19, 99, 'upi', 'paid', 'packed',
    null
  );

insert into public.delivery_assignments (order_id, employee_id)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');

insert into public.order_otps (order_id, otp_code)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', '123456');

insert into public.order_otp_secrets (order_id, otp_hash)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'not-readable-by-clients');

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',
  true
);

select is((select count(*)::int from public.profiles), 1, 'customer sees only their own profile');
select is(
  (select count(*)::int from public.profiles where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  0,
  'customer cannot read another profile'
);
select lives_ok(
  $$ update public.profiles set full_name = 'Customer A Updated' where id = auth.uid() $$,
  'customer can update their own display name'
);
select throws_ok(
  $$ update public.profiles set role = 'admin' where id = auth.uid() $$,
  '42501',
  null,
  'customer cannot change their own role'
);
select throws_ok(
  $$ insert into public.expenses (expense_date, category, description, amount) values (current_date, 'rent', 'x', 1) $$,
  '42501',
  null,
  'customer cannot write expenses'
);
select is((select count(*)::int from public.orders), 1, 'customer sees only their own order');
select is(
  (select count(*)::int from public.orders where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2'),
  0,
  'customer cannot read another customer order'
);
select is((select count(*)::int from public.order_otps), 1, 'customer can read their own handoff OTP');
select is((select count(*)::int from public.delivery_compensation), 0, 'customer cannot read rider pay');
select throws_ok(
  $$ select * from public.order_otp_secrets limit 1 $$,
  '42501',
  null,
  'OTP hashes have no client select grant'
);
select throws_ok(
  $$ select public.admin_adjust_stock('22222222-2222-4222-8222-222222222201', 1, 'test') $$,
  '42501',
  null,
  'customer cannot call admin stock RPC'
);

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated"}',
  true
);

select is((select count(*)::int from public.orders), 1, 'rider sees only the assigned order');
select is((select count(*)::int from public.order_otps), 0, 'rider cannot read customer OTPs');
select is((select count(*)::int from public.delivery_compensation), 1, 'rider can read their own pay');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"dddddddd-dddd-4ddd-8ddd-dddddddddddd","role":"authenticated"}',
  true
);

select is((select count(*)::int from public.orders), 2, 'admin sees all orders');
select is((select count(*)::int from public.expenses), 1, 'admin sees expenses');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select ok((select count(*) from public.categories) >= 1, 'anon can read active categories');
select throws_ok(
  $$ select * from public.profiles limit 1 $$,
  '42501',
  null,
  'anon cannot read profiles'
);

reset role;

select * from finish();
rollback;
