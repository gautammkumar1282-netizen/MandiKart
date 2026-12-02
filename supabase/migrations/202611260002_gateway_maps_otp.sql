-- Razorpay checkout metadata, exact map coordinates, live rider locations and a
-- hardened delivery OTP flow.
--
-- This migration is additive. Existing COD and manual-UPI orders keep working;
-- the new client code falls back gracefully when the migration has not been
-- applied yet.

-- ---------------------------------------------------------------------------
-- Coordinates and gateway metadata
-- ---------------------------------------------------------------------------

alter table public.addresses
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists geocoded_at timestamptz;

alter table public.store_settings
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

-- Postgres has no "add constraint if not exists", so the range checks are
-- guarded to keep this migration safe to run again after a partial apply.
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.addresses'::regclass
       and conname = 'addresses_latitude_range'
  ) then
    alter table public.addresses
      add constraint addresses_latitude_range
        check (latitude is null or latitude between -90 and 90) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.addresses'::regclass
       and conname = 'addresses_longitude_range'
  ) then
    alter table public.addresses
      add constraint addresses_longitude_range
        check (longitude is null or longitude between -180 and 180) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.store_settings'::regclass
       and conname = 'store_settings_latitude_range'
  ) then
    alter table public.store_settings
      add constraint store_settings_latitude_range
        check (latitude is null or latitude between -90 and 90) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.store_settings'::regclass
       and conname = 'store_settings_longitude_range'
  ) then
    alter table public.store_settings
      add constraint store_settings_longitude_range
        check (longitude is null or longitude between -180 and 180) not valid;
  end if;
end
$$;

-- Start from the demo city centre. The owner can move the pin in
-- Admin → Settings → Delivery & checkout.
update public.store_settings
   set latitude = coalesce(latitude, 28.6692),
       longitude = coalesce(longitude, 77.4538)
 where latitude is null or longitude is null;

alter table public.orders
  add column if not exists gateway_provider text,
  add column if not exists gateway_order_id text,
  add column if not exists gateway_payment_id text,
  add column if not exists gateway_status text,
  add column if not exists payment_failure_reason text;

alter table public.payments
  add column if not exists provider text,
  add column if not exists provider_order_id text,
  add column if not exists provider_payment_id text,
  add column if not exists provider_signature text,
  add column if not exists gateway_status text,
  add column if not exists failure_reason text;

create index if not exists orders_gateway_order_idx
  on public.orders (gateway_order_id)
  where gateway_order_id is not null;

create index if not exists payments_gateway_order_idx
  on public.payments (provider_order_id)
  where provider_order_id is not null;

-- ---------------------------------------------------------------------------
-- Live rider location
-- ---------------------------------------------------------------------------

create table if not exists public.delivery_locations (
  order_id uuid primary key references public.orders (id) on delete cascade,
  employee_id uuid not null references public.delivery_employees (id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m numeric(8, 2),
  updated_at timestamptz not null default now()
);

alter table public.delivery_locations enable row level security;

drop policy if exists delivery_locations_select_visible on public.delivery_locations;
create policy delivery_locations_select_visible on public.delivery_locations
for select to authenticated
using (
  employee_id = auth.uid()
  or public.is_admin()
  or public.order_belongs_to_customer(order_id)
);

grant select on public.delivery_locations to authenticated;
grant all on public.delivery_locations to service_role;

create or replace function public.delivery_update_location(
  p_order_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_m numeric default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  perform private.assert_delivery();

  if p_latitude is null or p_latitude < -90 or p_latitude > 90
     or p_longitude is null or p_longitude < -180 or p_longitude > 180 then
    raise exception 'Enter a valid map location.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.assigned_employee_id <> auth.uid()
     or v_order.status not in ('picked_up', 'out_for_delivery') then
    raise exception 'Start this delivery before sharing your location.';
  end if;

  insert into public.delivery_locations (
    order_id, employee_id, latitude, longitude, accuracy_m, updated_at
  ) values (
    p_order_id, auth.uid(), p_latitude, p_longitude,
    case when p_accuracy_m is null or p_accuracy_m < 0 then null
         else round(p_accuracy_m, 2) end,
    now()
  )
  on conflict (order_id) do update
    set employee_id = excluded.employee_id,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        accuracy_m = excluded.accuracy_m,
        updated_at = now();
end;
$$;

revoke all on function public.delivery_update_location(uuid, double precision, double precision, numeric)
  from public, anon;
grant execute on function public.delivery_update_location(uuid, double precision, double precision, numeric)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Stronger delivery OTP
-- ---------------------------------------------------------------------------

alter table public.order_otp_secrets
  add column if not exists attempt_count integer not null default 0,
  add column if not exists locked_until timestamptz,
  add column if not exists last_attempt_at timestamptz,
  add column if not exists verified_at timestamptz,
  add column if not exists verification_token uuid,
  add column if not exists verification_expires_at timestamptz;

-- Customers may only read the plaintext demo copy while the rider is actually
-- out for delivery. The hardened client uses get_delivery_otp() instead, but
-- this policy keeps the workspace loader safe as well.
drop policy if exists order_otps_select_customer on public.order_otps;
drop policy if exists order_otps_select_active_customer on public.order_otps;
create policy order_otps_select_active_customer on public.order_otps
for select to authenticated
using (
  public.order_belongs_to_customer(order_id)
  and exists (
    select 1 from public.orders o
     where o.id = order_otps.order_id
       and o.status = 'out_for_delivery'
  )
);

create or replace function public.get_delivery_otp(p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_secret public.order_otp_secrets%rowtype;
  v_code text;
begin
  if auth.uid() is null then
    raise exception 'Sign in to view the delivery OTP.' using errcode = '42501';
  end if;

  select * into v_order
    from public.orders
   where id = p_order_id and customer_id = auth.uid();
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.status <> 'out_for_delivery' then
    raise exception 'The delivery OTP becomes available when the rider starts delivery.';
  end if;

  select * into v_secret from public.order_otp_secrets where order_id = p_order_id;
  if not found then
    raise exception 'No delivery OTP exists for this order. Contact the store.';
  end if;
  if v_secret.locked_until is not null and v_secret.locked_until > now() then
    raise exception 'Too many incorrect attempts. Contact the store to reset the OTP.';
  end if;
  if v_secret.expires_at < now() then
    raise exception 'The delivery OTP has expired. Contact the store.';
  end if;

  select otp_code into v_code from public.order_otps where order_id = p_order_id;
  if v_code is null then
    raise exception 'No delivery OTP exists for this order. Contact the store.';
  end if;
  return v_code;
end;
$$;

revoke all on function public.get_delivery_otp(uuid) from public, anon;
grant execute on function public.get_delivery_otp(uuid) to authenticated;

-- Rotate the OTP when the rider actually leaves, not when the order is placed.
create or replace function public.delivery_start(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order public.orders%rowtype;
  v_otp text;
begin
  perform private.assert_delivery();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.assigned_employee_id <> auth.uid() or v_order.status <> 'picked_up' then
    raise exception 'Confirm pickup before starting delivery.';
  end if;

  v_otp := lpad(
    ((('x' || encode(extensions.gen_random_bytes(3), 'hex'))::bit(24)::int) % 1000000)::text,
    6,
    '0'
  );

  insert into public.order_otp_secrets (
    order_id, otp_hash, expires_at, attempt_count, locked_until,
    last_attempt_at, verified_at, verification_token, verification_expires_at
  ) values (
    p_order_id, crypt(v_otp, gen_salt('bf', 10)), now() + interval '2 hours',
    0, null, null, null, null, null
  )
  on conflict (order_id) do update
    set otp_hash = excluded.otp_hash,
        expires_at = excluded.expires_at,
        attempt_count = 0,
        locked_until = null,
        last_attempt_at = null,
        verified_at = null,
        verification_token = null,
        verification_expires_at = null;

  insert into public.order_otps (order_id, otp_code, expires_at)
  values (p_order_id, v_otp, now() + interval '2 hours')
  on conflict (order_id) do update
    set otp_code = excluded.otp_code,
        expires_at = excluded.expires_at,
        created_at = now();

  update public.orders set status = 'out_for_delivery', out_for_delivery_at = now()
   where id = p_order_id;
  update public.delivery_assignments
     set out_for_delivery_at = now()
   where order_id = p_order_id and employee_id = auth.uid() and released_at is null;
  insert into public.order_events (order_id, status, note, actor, actor_id)
  values (
    p_order_id, 'out_for_delivery',
    'On the way to the customer. A fresh delivery OTP is now available.',
    'delivery', auth.uid()
  );
end;
$$;

-- Verifies the customer OTP and returns a short-lived proof. Returning JSON
-- (instead of raising) lets failed-attempt counters commit, which makes the
-- rate limit real rather than being rolled back with the exception.
create or replace function public.delivery_verify_otp(
  p_order_id uuid,
  p_otp text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order public.orders%rowtype;
  v_secret public.order_otp_secrets%rowtype;
  v_attempts integer;
  v_token uuid;
begin
  perform private.assert_delivery();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.assigned_employee_id <> auth.uid() or v_order.status <> 'out_for_delivery' then
    raise exception 'Start delivery before verifying the OTP.';
  end if;

  select * into v_secret from public.order_otp_secrets where order_id = p_order_id for update;
  if not found then
    return jsonb_build_object(
      'ok', false,
      'code', 'missing',
      'message', 'No delivery OTP exists for this order. Contact the store.'
    );
  end if;
  if v_secret.locked_until is not null and v_secret.locked_until > now() then
    return jsonb_build_object(
      'ok', false,
      'code', 'locked',
      'message', 'Too many incorrect attempts. Contact the store to reset the OTP.'
    );
  end if;
  if v_secret.expires_at < now() then
    return jsonb_build_object(
      'ok', false,
      'code', 'expired',
      'message', 'The delivery OTP has expired. Contact the store to reset it.'
    );
  end if;

  if crypt(coalesce(trim(p_otp), ''), v_secret.otp_hash) <> v_secret.otp_hash then
    v_attempts := v_secret.attempt_count + 1;
    update public.order_otp_secrets
       set attempt_count = v_attempts,
           last_attempt_at = now(),
           locked_until = case
             when v_attempts >= 5 then now() + interval '10 minutes'
             else locked_until
           end
     where order_id = p_order_id;

    if v_attempts >= 5 then
      return jsonb_build_object(
        'ok', false,
        'code', 'locked',
        'message', 'Too many incorrect attempts. Contact the store to reset the OTP.'
      );
    end if;
    return jsonb_build_object(
      'ok', false,
      'code', 'mismatch',
      'message', format('The OTP does not match. %s attempt(s) remaining.', 5 - v_attempts),
      'attemptsRemaining', 5 - v_attempts
    );
  end if;

  v_token := gen_random_uuid();
  update public.order_otp_secrets
     set attempt_count = 0,
         verified_at = now(),
         verification_token = v_token,
         verification_expires_at = now() + interval '5 minutes'
   where order_id = p_order_id;

  return jsonb_build_object('ok', true, 'token', v_token);
end;
$$;

revoke all on function public.delivery_verify_otp(uuid, text) from public, anon;
grant execute on function public.delivery_verify_otp(uuid, text) to authenticated;

create or replace function public.delivery_complete(
  p_order_id uuid,
  p_otp text,
  p_cod_collected boolean
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order public.orders%rowtype;
  v_secret public.order_otp_secrets%rowtype;
  v_payment_note text;
begin
  perform private.assert_delivery();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.assigned_employee_id <> auth.uid() or v_order.status <> 'out_for_delivery' then
    raise exception 'Start delivery before completing it.';
  end if;
  if v_order.payment_method = 'cod' and p_cod_collected is not true then
    raise exception 'Confirm that the cash was collected before completing.';
  end if;

  select * into v_secret from public.order_otp_secrets where order_id = p_order_id for update;
  if not found or v_secret.expires_at < now() then
    raise exception 'The delivery OTP has expired. Contact the store.';
  end if;
  if v_secret.locked_until is not null and v_secret.locked_until > now() then
    raise exception 'Too many incorrect attempts. Contact the store to reset the OTP.';
  end if;
  if v_secret.verification_token is null
     or v_secret.verification_expires_at is null
     or v_secret.verification_expires_at < now() then
    raise exception 'Verify the customer OTP again before completing this delivery.';
  end if;
  if crypt(coalesce(trim(p_otp), ''), v_secret.otp_hash) <> v_secret.otp_hash then
    raise exception 'The OTP does not match. Ask the customer again.';
  end if;

  update public.orders
     set status = 'delivered',
         delivered_at = now(),
         payment_status = case when payment_method = 'cod' then 'paid' else payment_status end
   where id = p_order_id;

  update public.payments
     set status = case when method = 'cod' then 'paid' else status end,
         verified_at = case when method = 'cod' then now() else verified_at end
   where order_id = p_order_id;

  update public.delivery_assignments
     set delivered_at = now()
   where order_id = p_order_id and employee_id = auth.uid() and released_at is null;

  update public.delivery_locations
     set updated_at = now()
   where order_id = p_order_id;

  v_payment_note := case
    when v_order.payment_method = 'cod' then 'Cash collected.'
    when v_order.payment_status = 'paid' then 'Online payment was already received.'
    else 'Payment remains pending store verification.'
  end;

  insert into public.order_events (order_id, status, note, actor, actor_id)
  values (
    p_order_id, 'delivered',
    'Delivered and verified with OTP. ' || v_payment_note,
    'delivery', auth.uid()
  );

  delete from public.order_otps where order_id = p_order_id;
  delete from public.order_otp_secrets where order_id = p_order_id;
end;
$$;

revoke all on function public.delivery_complete(uuid, text, boolean) from public, anon;
grant execute on function public.delivery_complete(uuid, text, boolean) to authenticated;

create or replace function public.admin_reset_delivery_otp(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_order public.orders%rowtype;
  v_otp text;
begin
  perform private.assert_admin();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.status not in ('assigned', 'picked_up', 'out_for_delivery') then
    raise exception 'A delivery OTP can only be reset while the order is with the rider.';
  end if;

  v_otp := lpad(
    ((('x' || encode(extensions.gen_random_bytes(3), 'hex'))::bit(24)::int) % 1000000)::text,
    6,
    '0'
  );

  insert into public.order_otp_secrets (
    order_id, otp_hash, expires_at, attempt_count, locked_until,
    last_attempt_at, verified_at, verification_token, verification_expires_at
  ) values (
    p_order_id, crypt(v_otp, gen_salt('bf', 10)), now() + interval '2 hours',
    0, null, null, null, null, null
  )
  on conflict (order_id) do update
    set otp_hash = excluded.otp_hash,
        expires_at = excluded.expires_at,
        attempt_count = 0,
        locked_until = null,
        last_attempt_at = null,
        verified_at = null,
        verification_token = null,
        verification_expires_at = null;

  insert into public.order_otps (order_id, otp_code, expires_at)
  values (p_order_id, v_otp, now() + interval '2 hours')
  on conflict (order_id) do update
    set otp_code = excluded.otp_code,
        expires_at = excluded.expires_at,
        created_at = now();

  insert into public.order_events (order_id, status, note, actor, actor_id)
  values (
    p_order_id, v_order.status,
    'Delivery OTP reset by the store.', 'admin', auth.uid()
  );
end;
$$;

revoke all on function public.admin_reset_delivery_otp(uuid) from public, anon;
grant execute on function public.admin_reset_delivery_otp(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Gateway payment application (called by the Razorpay Edge Functions with the
-- service-role key; never exposed to the browser).
-- ---------------------------------------------------------------------------

create or replace function public.apply_gateway_payment(
  p_order_id uuid,
  p_provider text,
  p_provider_order_id text,
  p_provider_payment_id text,
  p_provider_signature text,
  p_status text,
  p_failure_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_new_status public.payment_status;
  v_already_paid boolean;
begin
  if p_status not in ('paid', 'failed') then
    raise exception 'Unsupported gateway status.';
  end if;
  if nullif(trim(p_provider), '') is null then
    raise exception 'Gateway provider is required.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;

  if p_status = 'failed' then
    update public.orders
       set gateway_provider = p_provider,
           gateway_order_id = coalesce(p_provider_order_id, gateway_order_id),
           gateway_status = 'failed',
           payment_failure_reason = coalesce(nullif(trim(p_failure_reason), ''), 'Payment failed.')
     where id = p_order_id;

    update public.payments
       set provider = p_provider,
           provider_order_id = coalesce(p_provider_order_id, provider_order_id),
           gateway_status = 'failed',
           failure_reason = coalesce(nullif(trim(p_failure_reason), ''), 'Payment failed.')
     where order_id = p_order_id;

    insert into public.order_events (order_id, status, note, actor)
    values (
      p_order_id, v_order.status,
      'Online payment failed: ' || coalesce(nullif(trim(p_failure_reason), ''), 'gateway declined the payment.'),
      'system'
    );
    return;
  end if;

  v_already_paid := v_order.payment_status = 'paid';
  v_new_status := case
    when v_order.status = 'cancelled' then 'refund_pending'
    else 'paid'
  end;

  update public.orders
     set payment_status = v_new_status,
         gateway_provider = p_provider,
         gateway_order_id = coalesce(p_provider_order_id, gateway_order_id),
         gateway_payment_id = coalesce(p_provider_payment_id, gateway_payment_id),
         gateway_status = 'captured',
         payment_failure_reason = null
   where id = p_order_id;

  insert into public.payments (
    order_id, method, status, amount, provider, provider_order_id,
    provider_payment_id, provider_signature, gateway_status, verified_at
  ) values (
    p_order_id, 'razorpay', v_new_status, v_order.total, p_provider,
    p_provider_order_id, p_provider_payment_id, p_provider_signature,
    'captured', now()
  )
  on conflict (order_id) do update
    set status = excluded.status,
        provider = excluded.provider,
        provider_order_id = coalesce(excluded.provider_order_id, public.payments.provider_order_id),
        provider_payment_id = coalesce(excluded.provider_payment_id, public.payments.provider_payment_id),
        provider_signature = coalesce(excluded.provider_signature, public.payments.provider_signature),
        gateway_status = 'captured',
        failure_reason = null,
        verified_at = now();

  if not v_already_paid then
    insert into public.order_events (order_id, status, note, actor)
    values (
      p_order_id, v_order.status,
      case
        when v_order.status = 'cancelled'
          then 'Online payment received after cancellation. Refund is pending.'
        else 'Online payment received via ' || p_provider || '.'
      end,
      'system'
    );
  end if;
end;
$$;

revoke all on function public.apply_gateway_payment(uuid, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.apply_gateway_payment(uuid, text, text, text, text, text, text)
  to service_role;

-- ---------------------------------------------------------------------------
-- place_order: carry map coordinates into the order snapshot and describe
-- gateway orders accurately.
-- ---------------------------------------------------------------------------

create or replace function public.place_order(
  p_address_id uuid,
  p_items jsonb,
  p_payment_method public.payment_method,
  p_upi_reference text default null,
  p_customer_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_customer public.profiles%rowtype;
  v_address public.addresses%rowtype;
  v_settings public.store_settings%rowtype;
  v_item record;
  v_product public.products%rowtype;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(10, 2) := 0;
  v_delivery_fee numeric(10, 2);
  v_item_total numeric(10, 2);
  v_otp text;
  v_expires_at timestamptz := now() + interval '24 hours';
  v_note text;
begin
  if auth.uid() is null then
    raise exception 'Sign in to place an order.' using errcode = '42501';
  end if;

  select * into v_customer
    from public.profiles
   where id = auth.uid() and is_active;
  if not found or v_customer.role <> 'customer' then
    raise exception 'A customer account is required to place an order.';
  end if;

  select * into v_settings from public.store_settings where id;
  if not found then
    raise exception 'Store settings are not configured.';
  end if;
  if not v_settings.is_accepting_orders then
    raise exception 'The store is not accepting orders right now.';
  end if;

  select * into v_address
    from public.addresses
   where id = p_address_id and customer_id = auth.uid();
  if not found then
    raise exception 'Choose a valid delivery address.';
  end if;
  if not (v_address.pincode = any (v_settings.serviceable_pincodes)) then
    raise exception 'This address is outside the current delivery area.';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 50 then
    raise exception 'Your cart is empty or has too many items.';
  end if;

  if (select count(*) from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric))
     <> (select count(distinct product_id) from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)) then
    raise exception 'Duplicate products are not allowed in one order.';
  end if;

  v_order_number := 'SBZ-' || extract(year from now())::int || '-' || nextval('public.order_number_seq');
  v_note := nullif(trim(p_customer_note), '');
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Keep the delivery note under 500 characters.';
  end if;
  if p_upi_reference is not null and char_length(trim(p_upi_reference)) > 100 then
    raise exception 'Keep the UPI reference under 100 characters.';
  end if;

  insert into public.orders (
    order_number, customer_id, address_id, address_snapshot, customer_name,
    customer_phone, subtotal, delivery_fee, total, payment_method, payment_status,
    status, customer_note, upi_reference
  ) values (
    v_order_number, v_customer.id, v_address.id,
    jsonb_build_object(
      'label', v_address.label,
      'contactName', v_address.contact_name,
      'phone', v_address.phone,
      'line1', v_address.line1,
      'line2', v_address.line2,
      'landmark', v_address.landmark,
      'city', v_address.city,
      'pincode', v_address.pincode,
      'latitude', v_address.latitude,
      'longitude', v_address.longitude
    ),
    v_customer.full_name, coalesce(v_customer.phone, v_address.phone),
    0, 0, 0, p_payment_method, 'pending', 'placed', v_note,
    case when p_payment_method::text = 'upi'
      then nullif(trim(p_upi_reference), '') else null end
  )
  returning id into v_order_id;

  for v_item in
    select product_id, quantity
      from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
     order by product_id
  loop
    if v_item.product_id is null or v_item.quantity is null or v_item.quantity <= 0 then
      raise exception 'Every cart item needs a valid quantity.';
    end if;

    select * into v_product
      from public.products
     where id = v_item.product_id
     for update;
    if not found or v_product.is_archived then
      raise exception 'A product in your cart is unavailable.';
    end if;
    if not v_product.is_available then
      raise exception '% is currently unavailable.', v_product.name;
    end if;
    if v_product.min_order_qty > 0 and v_item.quantity < v_product.min_order_qty then
      raise exception 'The minimum order for % is % %.',
        v_product.name, v_product.min_order_qty, v_product.unit_label;
    end if;
    if v_item.quantity > v_product.stock_qty then
      raise exception 'Only % % of % is available.',
        v_product.stock_qty, v_product.unit_label, v_product.name;
    end if;
    if v_item.quantity / v_product.step <> trunc(v_item.quantity / v_product.step) then
      raise exception 'Choose a valid quantity for %.', v_product.name;
    end if;

    v_item_total := round(v_product.price * v_item.quantity, 2);
    v_subtotal := v_subtotal + v_item_total;

    insert into public.order_items (
      order_id, product_id, name, hindi_name, image, unit, unit_label,
      unit_price, quantity, line_total, unit_cost
    ) values (
      v_order_id, v_product.id, v_product.name, v_product.hindi_name,
      v_product.image, v_product.unit, v_product.unit_label,
      v_product.price, v_item.quantity, v_item_total, v_product.avg_cost
    );

    update public.products
       set stock_qty = round(stock_qty - v_item.quantity, 3)
     where id = v_product.id;

    insert into public.inventory_movements (
      product_id, movement_type, quantity, note, order_id, created_by, unit_cost
    ) values (
      v_product.id, 'order', -v_item.quantity,
      'Reserved for order ' || v_order_number, v_order_id, auth.uid(),
      v_product.avg_cost
    );
  end loop;

  v_delivery_fee := case
    when v_subtotal >= v_settings.free_delivery_threshold then 0
    else v_settings.delivery_fee
  end;

  update public.orders
     set subtotal = v_subtotal, delivery_fee = v_delivery_fee, total = v_subtotal + v_delivery_fee
   where id = v_order_id;

  insert into public.payments (
    order_id, method, status, amount, upi_reference
  ) values (
    v_order_id, p_payment_method, 'pending', v_subtotal + v_delivery_fee,
    case when p_payment_method::text = 'upi'
      then nullif(trim(p_upi_reference), '') else null end
  );

  v_otp := lpad(
    ((('x' || encode(extensions.gen_random_bytes(3), 'hex'))::bit(24)::int) % 1000000)::text,
    6,
    '0'
  );
  insert into public.order_otp_secrets (order_id, otp_hash, expires_at)
  values (v_order_id, crypt(v_otp, gen_salt('bf', 10)), v_expires_at);
  insert into public.order_otps (order_id, otp_code, expires_at)
  values (v_order_id, v_otp, v_expires_at);

  insert into public.order_events (order_id, status, note, actor)
  values (
    v_order_id, 'placed',
    case
      when p_payment_method::text = 'razorpay'
        then 'Order received. Complete the online payment to confirm it.'
      when p_payment_method::text = 'upi'
        then 'Order received. Online payment awaits store verification.'
      else 'Order received. Pay cash on delivery.'
    end,
    'system'
  );

  return v_order_id;
end;
$$;

revoke all on function public.place_order(uuid, jsonb, public.payment_method, text, text)
  from public, anon;
grant execute on function public.place_order(uuid, jsonb, public.payment_method, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Store settings: keep an exact pinned store location for the live map.
-- ---------------------------------------------------------------------------

create or replace function public.save_store_settings(p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pincodes text[];
  v_pincode text;
begin
  perform private.assert_admin();

  if p_patch ? 'serviceable_pincodes' then
    select array_agg(distinct trim(pins.value))
      into v_pincodes
      from jsonb_array_elements_text(p_patch -> 'serviceable_pincodes') as pins(value)
     where nullif(trim(pins.value), '') is not null;
    if v_pincodes is null or cardinality(v_pincodes) = 0 then
      raise exception 'Add at least one serviceable pincode.';
    end if;
    foreach v_pincode in array v_pincodes loop
      if v_pincode !~ '^[0-9]{6}$' then
        raise exception 'Serviceable pincodes must be six digits.';
      end if;
    end loop;
  end if;

  update public.store_settings
     set store_name = coalesce(nullif(p_patch ->> 'store_name', ''), store_name),
         tagline = coalesce(nullif(p_patch ->> 'tagline', ''), tagline),
         phone = coalesce(nullif(p_patch ->> 'phone', ''), phone),
         email = coalesce(nullif(p_patch ->> 'email', ''), email),
         address = coalesce(nullif(p_patch ->> 'address', ''), address),
         city = coalesce(nullif(p_patch ->> 'city', ''), city),
         opening_hours = coalesce(nullif(p_patch ->> 'opening_hours', ''), opening_hours),
         upi_id = coalesce(nullif(p_patch ->> 'upi_id', ''), upi_id),
         is_accepting_orders = coalesce((p_patch ->> 'is_accepting_orders')::boolean, is_accepting_orders),
         delivery_radius_km = coalesce((p_patch ->> 'delivery_radius_km')::numeric, delivery_radius_km),
         delivery_fee = coalesce((p_patch ->> 'delivery_fee')::numeric, delivery_fee),
         free_delivery_threshold = coalesce((p_patch ->> 'free_delivery_threshold')::numeric, free_delivery_threshold),
         serviceable_pincodes = coalesce(v_pincodes, serviceable_pincodes),
         delivery_estimate = coalesce(nullif(p_patch ->> 'delivery_estimate', ''), delivery_estimate),
         latitude = coalesce((p_patch ->> 'latitude')::double precision, latitude),
         longitude = coalesce((p_patch ->> 'longitude')::double precision, longitude)
   where id;

  if not found then
    raise exception 'Store settings are not configured.';
  end if;
end;
$$;

revoke all on function public.save_store_settings(jsonb) from public, anon;
grant execute on function public.save_store_settings(jsonb) to authenticated;

