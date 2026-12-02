-- Customer checkout and the delivery state machine. Prices, fees, totals,
-- stock, OTPs and payment state are always calculated here, never trusted from
-- the browser.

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
      'pincode', v_address.pincode
    ),
    v_customer.full_name, coalesce(v_customer.phone, v_address.phone),
    0, 0, 0, p_payment_method, 'pending', 'placed', v_note,
    case when p_payment_method = 'upi' then nullif(trim(p_upi_reference), '') else null end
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
      unit_price, quantity, line_total
    ) values (
      v_order_id, v_product.id, v_product.name, v_product.hindi_name,
      v_product.image, v_product.unit, v_product.unit_label,
      v_product.price, v_item.quantity, v_item_total
    );

    update public.products
       set stock_qty = stock_qty - v_item.quantity
     where id = v_product.id;

    insert into public.inventory_movements (
      product_id, movement_type, quantity, note, order_id, created_by
    ) values (
      v_product.id, 'order', -v_item.quantity,
      'Reserved for order ' || v_order_number, v_order_id, auth.uid()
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
    case when p_payment_method = 'upi' then nullif(trim(p_upi_reference), '') else null end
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
    case when p_payment_method = 'upi'
      then 'Order received. Online payment awaits store verification.'
      else 'Order received. Pay cash on delivery.'
    end,
    'system'
  );

  return v_order_id;
end;
$$;

create or replace function public.admin_set_order_status(
  p_order_id uuid,
  p_status public.order_status
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_note text;
begin
  perform private.assert_admin();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  perform private.assert_order_transition_phase(v_order.status, p_status);

  v_note := case p_status
    when 'confirmed' then 'Order confirmed by the store.'
    when 'packed' then 'Order packed and ready for handoff.'
    else 'Order status updated.'
  end;

  update public.orders set status = p_status where id = p_order_id;
  insert into public.order_events (order_id, status, note, actor, actor_id)
  values (p_order_id, p_status, v_note, 'admin', auth.uid());
end;
$$;

create or replace function public.admin_assign_delivery(
  p_order_id uuid,
  p_employee_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_employee public.delivery_employees%rowtype;
  v_note text;
begin
  perform private.assert_admin();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.status not in ('packed', 'assigned') then
    raise exception 'Only packed or assigned orders can be assigned to delivery.';
  end if;

  select * into v_employee
    from public.delivery_employees
   where id = p_employee_id and is_active and is_on_duty;
  if not found then
    raise exception 'Choose an active delivery employee who is on duty.';
  end if;
  if v_order.assigned_employee_id = p_employee_id and v_order.status = 'assigned' then
    return;
  end if;

  update public.delivery_assignments
     set released_at = now()
   where order_id = p_order_id and released_at is null;

  insert into public.delivery_assignments (order_id, employee_id, assigned_by)
  values (p_order_id, p_employee_id, auth.uid());

  v_note := case when v_order.status = 'assigned'
    then 'Delivery reassigned to ' || v_employee.name || '.'
    else 'Delivery assigned to ' || v_employee.name || '.'
  end;

  update public.orders
     set status = 'assigned', assigned_employee_id = p_employee_id, assigned_at = now()
   where id = p_order_id;

  insert into public.order_events (order_id, status, note, actor, actor_id)
  values (p_order_id, 'assigned', v_note, 'admin', auth.uid());
end;
$$;

create or replace function public.delivery_confirm_pickup(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  perform private.assert_delivery();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.assigned_employee_id <> auth.uid() or v_order.status <> 'assigned' then
    raise exception 'This order is not ready for pickup by you.';
  end if;

  update public.orders set status = 'picked_up', picked_up_at = now() where id = p_order_id;
  update public.delivery_assignments
     set picked_up_at = now()
   where order_id = p_order_id and employee_id = auth.uid() and released_at is null;
  insert into public.order_events (order_id, status, note, actor, actor_id)
  values (p_order_id, 'picked_up', 'Picked up from the store.', 'delivery', auth.uid());
end;
$$;

create or replace function public.delivery_start(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  perform private.assert_delivery();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.assigned_employee_id <> auth.uid() or v_order.status <> 'picked_up' then
    raise exception 'Confirm pickup before starting delivery.';
  end if;

  update public.orders set status = 'out_for_delivery', out_for_delivery_at = now()
   where id = p_order_id;
  update public.delivery_assignments
     set out_for_delivery_at = now()
   where order_id = p_order_id and employee_id = auth.uid() and released_at is null;
  insert into public.order_events (order_id, status, note, actor, actor_id)
  values (p_order_id, 'out_for_delivery', 'On the way to the customer.', 'delivery', auth.uid());
end;
$$;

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

  select * into v_secret from public.order_otp_secrets where order_id = p_order_id;
  if not found or v_secret.expires_at < now() then
    raise exception 'The delivery OTP has expired. Contact the store.';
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

  v_payment_note := case
    when v_order.payment_method = 'cod' then 'Cash collected.'
    when v_order.payment_status = 'paid' then 'UPI payment was already marked received.'
    else 'UPI payment remains pending store verification.'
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

create or replace function public.cancel_order(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_actor public.order_actor;
  v_item public.order_items%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in to cancel an order.' using errcode = '42501';
  end if;
  if nullif(trim(p_reason), '') is null then
    raise exception 'Add a cancellation reason.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.customer_id = auth.uid() then
    v_actor := 'customer';
  elsif public.is_admin() then
    v_actor := 'admin';
  else
    raise exception 'You cannot cancel this order.' using errcode = '42501';
  end if;
  if v_order.status not in ('placed', 'confirmed', 'packed', 'assigned') then
    raise exception 'This order can no longer be cancelled online.';
  end if;

  update public.orders
     set status = 'cancelled',
         cancelled_at = now(),
         cancellation_reason = trim(p_reason),
         payment_status = case
           when payment_status = 'paid' then 'refund_pending'
           else payment_status
         end
   where id = p_order_id;

  update public.payments
     set status = case when status = 'paid' then 'refund_pending' else status end
   where order_id = p_order_id;

  update public.delivery_assignments
     set released_at = now()
   where order_id = p_order_id and released_at is null;

  for v_item in select * from public.order_items where order_id = p_order_id
  loop
    update public.products
       set stock_qty = stock_qty + v_item.quantity
     where id = v_item.product_id;

    insert into public.inventory_movements (
      product_id, movement_type, quantity, note, order_id, created_by
    ) values (
      v_item.product_id, 'cancellation', v_item.quantity,
      'Restored after cancellation of ' || v_order.order_number,
      p_order_id, auth.uid()
    );
  end loop;

  insert into public.order_events (order_id, status, note, actor, actor_id)
  values (
    p_order_id, 'cancelled',
    'Cancelled by ' || v_actor || ': ' || trim(p_reason),
    v_actor, auth.uid()
  );

  delete from public.order_otps where order_id = p_order_id;
  delete from public.order_otp_secrets where order_id = p_order_id;
end;
$$;

create or replace function public.admin_mark_payment(
  p_order_id uuid,
  p_status public.payment_status
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  perform private.assert_admin();
  if p_status not in ('paid', 'refunded') then
    raise exception 'Only paid or refunded payments can be recorded.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if p_status = 'paid' and v_order.status = 'cancelled' then
    raise exception 'A cancelled order cannot be marked as paid.';
  end if;
  if p_status = 'paid' and v_order.payment_status <> 'pending' then
    raise exception 'Only pending payments can be marked as received.';
  end if;
  if p_status = 'refunded' and v_order.payment_status <> 'refund_pending' then
    raise exception 'This payment is not waiting for a refund.';
  end if;

  update public.orders set payment_status = p_status where id = p_order_id;
  update public.payments
     set status = p_status, verified_by = auth.uid(), verified_at = now()
   where order_id = p_order_id;
end;
$$;

revoke all on function public.place_order(uuid, jsonb, public.payment_method, text, text) from public, anon;
revoke all on function public.admin_set_order_status(uuid, public.order_status) from public, anon;
revoke all on function public.admin_assign_delivery(uuid, uuid) from public, anon;
revoke all on function public.delivery_confirm_pickup(uuid) from public, anon;
revoke all on function public.delivery_start(uuid) from public, anon;
revoke all on function public.delivery_complete(uuid, text, boolean) from public, anon;
revoke all on function public.cancel_order(uuid, text) from public, anon;
revoke all on function public.admin_mark_payment(uuid, public.payment_status) from public, anon;

grant execute on function public.place_order(uuid, jsonb, public.payment_method, text, text) to authenticated;
grant execute on function public.admin_set_order_status(uuid, public.order_status) to authenticated;
grant execute on function public.admin_assign_delivery(uuid, uuid) to authenticated;
grant execute on function public.delivery_confirm_pickup(uuid) to authenticated;
grant execute on function public.delivery_start(uuid) to authenticated;
grant execute on function public.delivery_complete(uuid, text, boolean) to authenticated;
grant execute on function public.cancel_order(uuid, text) to authenticated;
grant execute on function public.admin_mark_payment(uuid, public.payment_status) to authenticated;
