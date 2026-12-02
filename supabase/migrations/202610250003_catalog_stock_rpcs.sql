-- Catalog, stock, mandi-purchase and order-costing RPCs.
--
-- Rules enforced here, not in the browser:
--   * stock can only move through a recorded inventory movement;
--   * stock never goes negative;
--   * a product can never be ordered below its minimum or outside its step;
--   * mandi purchases are atomic and idempotent;
--   * weighted-average cost is rolled forward from landed purchase cost;
--   * the cost at the time of sale is snapshotted on the order item.

create or replace function public.admin_record_stock_movement(
  p_product_id uuid,
  p_delta numeric,
  p_movement_type public.stock_movement_type,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product public.products%rowtype;
  v_movement_id uuid;
  v_note text := nullif(trim(p_note), '');
begin
  perform private.assert_admin();

  if p_movement_type not in ('adjustment', 'spoilage', 'return') then
    raise exception 'Only corrections, spoilage and returns can be recorded here.';
  end if;
  if p_delta is null or p_delta = 0 then
    raise exception 'Enter a stock change.';
  end if;
  if v_note is null then
    raise exception 'Add a reason for this stock change.';
  end if;
  if p_movement_type = 'spoilage' and p_delta > 0 then
    raise exception 'Spoilage must reduce stock.';
  end if;
  if p_movement_type = 'return' and p_delta < 0 then
    raise exception 'A customer return must add stock.';
  end if;

  select * into v_product
    from public.products
   where id = p_product_id
   for update;
  if not found then
    raise exception 'Product not found.';
  end if;
  if v_product.stock_qty + p_delta < 0 then
    raise exception 'Stock cannot go below zero.';
  end if;

  update public.products
     set stock_qty = round(stock_qty + p_delta, 3)
   where id = p_product_id;

  insert into public.inventory_movements (
    product_id, movement_type, quantity, note, created_by, unit_cost
  ) values (
    p_product_id, p_movement_type, p_delta, v_note, auth.uid(), v_product.avg_cost
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$$;

-- Backwards-compatible wrapper used by older clients and bookmarks.
create or replace function public.admin_adjust_stock(
  p_product_id uuid,
  p_delta numeric,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_record_stock_movement(
    p_product_id, p_delta, 'adjustment', p_note
  );
end;
$$;

drop function if exists public.admin_record_mandi_purchase(
  text, date, jsonb, numeric, text, boolean
);

create or replace function public.admin_record_mandi_purchase(
  p_supplier text,
  p_purchase_date date,
  p_items jsonb,
  p_transport_cost numeric,
  p_additional_expenses numeric,
  p_notes text,
  p_apply_inventory boolean,
  p_client_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase_id uuid;
  v_existing_id uuid;
  v_item record;
  v_product public.products%rowtype;
  v_line_total numeric(12, 2);
  v_goods_total numeric(12, 2) := 0;
  v_total numeric(12, 2);
  v_transport numeric(10, 2) := greatest(coalesce(p_transport_cost, 0), 0);
  v_additional numeric(10, 2) := greatest(coalesce(p_additional_expenses, 0), 0);
  v_expenses numeric(12, 2);
  v_allocated numeric(12, 2);
  v_allocated_running numeric(12, 2) := 0;
  v_landed numeric(12, 4);
  v_old_stock numeric(10, 3);
  v_old_cost numeric(12, 4);
  v_new_cost numeric(12, 4);
  v_line_count integer;
  v_index integer := 0;
  v_apply boolean := coalesce(p_apply_inventory, true);
begin
  perform private.assert_admin();

  if nullif(trim(p_supplier), '') is null then
    raise exception 'Enter the supplier name.';
  end if;
  if p_purchase_date is null then
    raise exception 'Choose the purchase date.';
  end if;
  if p_purchase_date > current_date then
    raise exception 'Purchase date cannot be in the future.';
  end if;
  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one vegetable.';
  end if;

  -- Return the original purchase for a retried submission. The unique index
  -- on client_request_id also protects concurrent retries below.
  if p_client_request_id is not null then
    select id into v_existing_id
      from public.mandi_purchases
     where client_request_id = p_client_request_id;
    if found then
      return v_existing_id;
    end if;
  end if;

  if (select count(*)
        from jsonb_to_recordset(p_items)
          as x(product_id uuid, quantity numeric, unit_cost numeric))
     <> (select count(distinct product_id)
           from jsonb_to_recordset(p_items)
             as x(product_id uuid, quantity numeric, unit_cost numeric)) then
    raise exception 'Each product can appear only once in a mandi purchase.';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_items)
        as x(product_id uuid, quantity numeric, unit_cost numeric)
     where product_id is null
        or quantity is null or quantity <= 0
        or unit_cost is null or unit_cost < 0
  ) then
    raise exception 'Every item needs a product, a positive quantity and a cost of zero or more.';
  end if;

  v_line_count := jsonb_array_length(p_items);
  select coalesce(sum(round(quantity * unit_cost, 2)), 0)
    into v_goods_total
    from jsonb_to_recordset(p_items)
      as x(product_id uuid, quantity numeric, unit_cost numeric);
  v_expenses := v_transport + v_additional;
  v_total := v_goods_total + v_expenses;

  begin
    insert into public.mandi_purchases (
      supplier, purchase_date, transport_cost, additional_expenses, notes,
      total_cost, applied_to_inventory, created_by, client_request_id
    ) values (
      trim(p_supplier), p_purchase_date, v_transport, v_additional,
      coalesce(trim(p_notes), ''), v_total, v_apply, auth.uid(), p_client_request_id
    )
    returning id into v_purchase_id;
  exception when unique_violation then
    -- A concurrent retry won the race. Its transaction already owns the
    -- purchase and the stock movements, so do not apply anything again.
    select id into v_purchase_id
      from public.mandi_purchases
     where client_request_id = p_client_request_id;
    if v_purchase_id is null then
      raise;
    end if;
    return v_purchase_id;
  end;

  for v_item in
    select product_id, quantity, unit_cost
      from jsonb_to_recordset(p_items)
        as x(product_id uuid, quantity numeric, unit_cost numeric)
     order by product_id
  loop
    v_index := v_index + 1;

    select * into v_product
      from public.products
     where id = v_item.product_id
     for update;
    if not found then
      raise exception 'A selected product no longer exists.';
    end if;

    v_line_total := round(v_item.quantity * v_item.unit_cost, 2);

    -- Transport and additional expenses are allocated by line value. If the
    -- goods were free, split them evenly. The last line absorbs rounding so
    -- the allocated total always equals the recorded expenses.
    if v_index = v_line_count then
      v_allocated := greatest(0, v_expenses - v_allocated_running);
    elsif v_goods_total > 0 then
      v_allocated := round(v_expenses * v_line_total / v_goods_total, 2);
    else
      v_allocated := round(v_expenses / v_line_count, 2);
    end if;
    v_allocated_running := v_allocated_running + v_allocated;
    v_landed := round((v_line_total + v_allocated) / v_item.quantity, 4);

    insert into public.mandi_purchase_items (
      purchase_id, product_id, product_name, quantity, unit_label,
      unit_cost, line_total, allocated_cost, landed_unit_cost
    ) values (
      v_purchase_id, v_product.id, v_product.name, v_item.quantity,
      v_product.unit_label, v_item.unit_cost, v_line_total,
      v_allocated, v_landed
    );

    if v_apply then
      v_old_stock := v_product.stock_qty;
      v_old_cost := v_product.avg_cost;
      v_new_cost := round(
        ((v_old_stock * v_old_cost) + v_line_total + v_allocated)
        / (v_old_stock + v_item.quantity),
        4
      );

      update public.products
         set stock_qty = round(stock_qty + v_item.quantity, 3),
             avg_cost = v_new_cost
       where id = v_product.id;

      insert into public.inventory_movements (
        product_id, movement_type, quantity, note, created_by, unit_cost
      ) values (
        v_product.id, 'mandi_purchase', v_item.quantity,
        'Mandi purchase from ' || trim(p_supplier) || ' (purchase ' || v_purchase_id || ')',
        auth.uid(), v_landed
      );
    end if;
  end loop;

  return v_purchase_id;
end;
$$;

create or replace function public.admin_save_product(p_product jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := nullif(p_product ->> 'id', '')::uuid;
  v_existing public.products%rowtype;
  v_name text := trim(coalesce(p_product ->> 'name', ''));
  v_slug text;
  v_slug_base text;
  v_suffix integer := 2;
  v_category uuid := (p_product ->> 'category_id')::uuid;
  v_price numeric := (p_product ->> 'price')::numeric;
  v_mrp numeric := nullif(p_product ->> 'mrp', '')::numeric;
  v_unit public.product_unit := (p_product ->> 'unit')::public.product_unit;
  v_unit_label text;
  v_step numeric := (p_product ->> 'step')::numeric;
  v_min numeric := nullif(p_product ->> 'min_order_qty', '')::numeric;
  v_stock numeric := (p_product ->> 'stock_qty')::numeric;
  v_low numeric := (p_product ->> 'low_stock_threshold')::numeric;
begin
  perform private.assert_admin();

  if v_name = '' then
    raise exception 'Enter a product name.';
  end if;
  if not exists (select 1 from public.categories where id = v_category) then
    raise exception 'Choose a valid category.';
  end if;
  if v_price is null or v_price <= 0 then
    raise exception 'Price must be greater than zero.';
  end if;
  if v_mrp is not null and v_mrp < v_price then
    raise exception 'MRP cannot be lower than the selling price.';
  end if;
  if v_unit is null then
    raise exception 'Choose a unit.';
  end if;
  if v_step is null or v_step <= 0 then
    raise exception 'Choose a valid quantity step.';
  end if;
  if v_stock is null or v_stock < 0 then
    raise exception 'Stock cannot be negative.';
  end if;
  if v_low is null or v_low < 0 then
    raise exception 'Low-stock threshold cannot be negative.';
  end if;

  if v_min is null then
    v_min := v_step;
  end if;
  if v_min <= 0 then
    raise exception 'Minimum order quantity must be greater than zero.';
  end if;

  if v_unit in ('piece', 'bunch', 'pack') then
    if v_step <> trunc(v_step) then
      raise exception 'Count-based products must use a whole-number step.';
    end if;
    if v_min <> trunc(v_min) then
      raise exception 'Minimum order quantity must be a whole number for count-based products.';
    end if;
  end if;

  -- Price is always per base unit. Pack labels may describe the pack, but
  -- weight and count labels are fixed so the customer cannot see "per 250 g"
  -- next to a price that is actually per kg.
  v_unit_label := case v_unit
    when 'kg' then 'kg'
    when 'piece' then 'piece'
    when 'bunch' then 'bunch'
    else coalesce(nullif(trim(p_product ->> 'unit_label'), ''), 'pack')
  end;

  if v_id is not null then
    select * into v_existing from public.products where id = v_id for update;
    if not found then
      raise exception 'Product not found.';
    end if;
    v_slug := v_existing.slug;
  else
    v_slug_base := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
    if v_slug_base = '' then
      v_slug_base := 'product';
    end if;
    v_slug := v_slug_base;
    while exists (select 1 from public.products where slug = v_slug) loop
      v_slug := v_slug_base || '-' || v_suffix;
      v_suffix := v_suffix + 1;
    end loop;
  end if;

  if v_id is null then
    insert into public.products (
      slug, name, hindi_name, category_id, description, image, price, mrp,
      unit, unit_label, step, min_order_qty, stock_qty, low_stock_threshold,
      is_available, is_featured, origin, storage_tip
    ) values (
      v_slug, v_name, coalesce(p_product ->> 'hindi_name', ''),
      v_category, coalesce(p_product ->> 'description', ''),
      coalesce(p_product ->> 'image', '/images/tomato.jpg'), v_price, v_mrp,
      v_unit, v_unit_label, v_step, v_min, v_stock, v_low,
      coalesce((p_product ->> 'is_available')::boolean, true),
      coalesce((p_product ->> 'is_featured')::boolean, false),
      coalesce(p_product ->> 'origin', ''),
      coalesce(p_product ->> 'storage_tip', '')
    )
    returning id into v_id;

    if v_stock > 0 then
      insert into public.inventory_movements (
        product_id, movement_type, quantity, note, created_by, unit_cost
      ) values (
        v_id, 'adjustment', v_stock,
        'Opening stock when the product was created.', auth.uid(), 0
      );
    end if;
  else
    -- Stock is deliberately not written here. Every change must go through
    -- admin_record_stock_movement so the journal stays complete.
    update public.products
       set name = v_name,
           hindi_name = coalesce(p_product ->> 'hindi_name', ''),
           category_id = v_category,
           description = coalesce(p_product ->> 'description', ''),
           image = coalesce(p_product ->> 'image', image),
           price = v_price,
           mrp = v_mrp,
           unit = v_unit,
           unit_label = v_unit_label,
           step = v_step,
           min_order_qty = v_min,
           low_stock_threshold = v_low,
           is_available = coalesce((p_product ->> 'is_available')::boolean, is_available),
           is_featured = coalesce((p_product ->> 'is_featured')::boolean, is_featured),
           origin = coalesce(p_product ->> 'origin', ''),
           storage_tip = coalesce(p_product ->> 'storage_tip', '')
     where id = v_id;
  end if;

  return v_id;
end;
$$;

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
       set stock_qty = round(stock_qty + v_item.quantity, 3)
     where id = v_item.product_id;

    insert into public.inventory_movements (
      product_id, movement_type, quantity, note, order_id, created_by, unit_cost
    ) values (
      v_item.product_id, 'cancellation', v_item.quantity,
      'Restored after cancellation of ' || v_order.order_number,
      p_order_id, auth.uid(), v_item.unit_cost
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

revoke all on function public.admin_record_stock_movement(uuid, numeric, public.stock_movement_type, text) from public, anon;
revoke all on function public.admin_record_mandi_purchase(text, date, jsonb, numeric, numeric, text, boolean, uuid) from public, anon;

grant execute on function public.admin_record_stock_movement(uuid, numeric, public.stock_movement_type, text) to authenticated;
grant execute on function public.admin_record_mandi_purchase(text, date, jsonb, numeric, numeric, text, boolean, uuid) to authenticated;
