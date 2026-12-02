-- Administrator operations. Every function re-checks the caller's live profile
-- role, so hidden UI buttons are never the security boundary.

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
declare
  v_product public.products%rowtype;
begin
  perform private.assert_admin();
  if p_delta = 0 then
    raise exception 'Enter a stock change.';
  end if;
  if nullif(trim(p_note), '') is null then
    raise exception 'Add a reason for this stock change.';
  end if;

  select * into v_product from public.products where id = p_product_id for update;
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
    product_id, movement_type, quantity, note, created_by
  ) values (
    p_product_id, 'adjustment', p_delta, trim(p_note), auth.uid()
  );
end;
$$;

create or replace function public.admin_record_mandi_purchase(
  p_supplier text,
  p_purchase_date date,
  p_items jsonb,
  p_transport_cost numeric,
  p_notes text,
  p_apply_inventory boolean
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase_id uuid;
  v_item record;
  v_product public.products%rowtype;
  v_line_total numeric(10, 2);
  v_total numeric(10, 2) := 0;
  v_transport numeric(10, 2) := greatest(coalesce(p_transport_cost, 0), 0);
begin
  perform private.assert_admin();
  if nullif(trim(p_supplier), '') is null then
    raise exception 'Enter the supplier name.';
  end if;
  if p_purchase_date is null then
    raise exception 'Choose the purchase date.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one vegetable.';
  end if;
  if (select count(*) from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric, unit_cost numeric))
     <> (select count(distinct product_id) from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric, unit_cost numeric)) then
    raise exception 'Each product can appear only once in a mandi purchase.';
  end if;

  insert into public.mandi_purchases (
    supplier, purchase_date, transport_cost, notes, total_cost, applied_to_inventory, created_by
  ) values (
    trim(p_supplier), p_purchase_date, v_transport, coalesce(trim(p_notes), ''),
    0, coalesce(p_apply_inventory, false), auth.uid()
  )
  returning id into v_purchase_id;

  for v_item in
    select product_id, quantity, unit_cost
      from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric, unit_cost numeric)
     order by product_id
  loop
    select * into v_product from public.products where id = v_item.product_id for update;
    if not found then
      raise exception 'A selected product no longer exists.';
    end if;
    if v_item.quantity is null or v_item.quantity <= 0 then
      raise exception 'Purchase quantities must be positive.';
    end if;
    if v_item.unit_cost is null or v_item.unit_cost < 0 then
      raise exception 'Unit cost cannot be negative.';
    end if;

    v_line_total := round(v_item.quantity * v_item.unit_cost, 2);
    v_total := v_total + v_line_total;

    insert into public.mandi_purchase_items (
      purchase_id, product_id, product_name, quantity, unit_label, unit_cost, line_total
    ) values (
      v_purchase_id, v_product.id, v_product.name, v_item.quantity,
      v_product.unit_label, v_item.unit_cost, v_line_total
    );

    if coalesce(p_apply_inventory, false) then
      update public.products
         set stock_qty = stock_qty + v_item.quantity
       where id = v_product.id;

      insert into public.inventory_movements (
        product_id, movement_type, quantity, note, created_by
      ) values (
        v_product.id, 'mandi_purchase', v_item.quantity,
        'Mandi purchase from ' || trim(p_supplier), auth.uid()
      );
    end if;
  end loop;

  update public.mandi_purchases
     set total_cost = v_total + v_transport
   where id = v_purchase_id;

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
  v_step numeric := (p_product ->> 'step')::numeric;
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
  if v_step is null or v_step <= 0 then
    raise exception 'Choose a valid quantity step.';
  end if;
  if v_stock is null or v_stock < 0 then
    raise exception 'Stock cannot be negative.';
  end if;
  if v_low is null or v_low < 0 then
    raise exception 'Low-stock threshold cannot be negative.';
  end if;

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
      unit, unit_label, step, stock_qty, low_stock_threshold, is_available,
      is_featured, origin, storage_tip
    ) values (
      v_slug, v_name, coalesce(p_product ->> 'hindi_name', ''),
      v_category, coalesce(p_product ->> 'description', ''),
      coalesce(p_product ->> 'image', '/images/tomato.jpg'), v_price, v_mrp,
      (p_product ->> 'unit')::public.product_unit,
      coalesce(p_product ->> 'unit_label', 'kg'), v_step, v_stock, v_low,
      coalesce((p_product ->> 'is_available')::boolean, true),
      coalesce((p_product ->> 'is_featured')::boolean, false),
      coalesce(p_product ->> 'origin', ''),
      coalesce(p_product ->> 'storage_tip', '')
    )
    returning id into v_id;
  else
    if v_stock <> v_existing.stock_qty then
      insert into public.inventory_movements (
        product_id, movement_type, quantity, note, created_by
      ) values (
        v_id, 'adjustment', v_stock - v_existing.stock_qty,
        'Stock updated while saving the product.', auth.uid()
      );
    end if;

    update public.products
       set name = v_name,
           hindi_name = coalesce(p_product ->> 'hindi_name', ''),
           category_id = v_category,
           description = coalesce(p_product ->> 'description', ''),
           image = coalesce(p_product ->> 'image', image),
           price = v_price,
           mrp = v_mrp,
           unit = (p_product ->> 'unit')::public.product_unit,
           unit_label = coalesce(p_product ->> 'unit_label', unit_label),
           step = v_step,
           stock_qty = v_stock,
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

create or replace function public.admin_set_product_flags(
  p_product_id uuid,
  p_is_available boolean default null,
  p_is_archived boolean default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform private.assert_admin();
  update public.products
     set is_available = coalesce(p_is_available, is_available),
         is_archived = coalesce(p_is_archived, is_archived)
   where id = p_product_id;
  if not found then
    raise exception 'Product not found.';
  end if;
end;
$$;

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
         delivery_estimate = coalesce(nullif(p_patch ->> 'delivery_estimate', ''), delivery_estimate)
   where id;

  if not found then
    raise exception 'Store settings are not configured.';
  end if;
end;
$$;

create or replace function public.set_employee_duty(
  p_employee_id uuid,
  p_is_on_duty boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.is_admin() or auth.uid() = p_employee_id) then
    raise exception 'You cannot change this employee''s duty status.' using errcode = '42501';
  end if;

  update public.delivery_employees
     set is_on_duty = case when is_active then p_is_on_duty else false end
   where id = p_employee_id;

  if not found then
    raise exception 'Delivery employee not found.';
  end if;
end;
$$;

create or replace function public.admin_set_profile_active(
  p_profile_id uuid,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_active_admins integer;
begin
  perform private.assert_admin();
  if p_profile_id = auth.uid() then
    raise exception 'You cannot change your own account status.';
  end if;

  select * into v_profile from public.profiles where id = p_profile_id for update;
  if not found then
    raise exception 'Profile not found.';
  end if;

  if v_profile.role = 'admin' and v_profile.is_active and not p_is_active then
    select count(*) into v_active_admins
      from public.profiles
     where role = 'admin' and is_active;
    if v_active_admins <= 1 then
      raise exception 'The last active administrator cannot be deactivated.';
    end if;
  end if;
  if v_profile.role = 'delivery' and v_profile.is_active and not p_is_active
     and exists (
       select 1 from public.orders
        where assigned_employee_id = p_profile_id
          and status in ('assigned', 'picked_up', 'out_for_delivery')
     ) then
    raise exception 'Reassign active deliveries before deactivating this rider.';
  end if;

  perform set_config('sabzi.allow_profile_admin_change', 'on', true);
  update public.profiles set is_active = p_is_active where id = p_profile_id;
  perform set_config('sabzi.allow_profile_admin_change', 'off', true);

  if v_profile.role = 'delivery' then
    update public.delivery_employees
       set is_active = p_is_active,
           is_on_duty = case when p_is_active then is_on_duty else false end
     where id = p_profile_id;
  end if;
end;
$$;

revoke all on function public.admin_adjust_stock(uuid, numeric, text) from public, anon;
revoke all on function public.admin_record_mandi_purchase(text, date, jsonb, numeric, text, boolean) from public, anon;
revoke all on function public.admin_save_product(jsonb) from public, anon;
revoke all on function public.admin_set_product_flags(uuid, boolean, boolean) from public, anon;
revoke all on function public.save_store_settings(jsonb) from public, anon;
revoke all on function public.set_employee_duty(uuid, boolean) from public, anon;
revoke all on function public.admin_set_profile_active(uuid, boolean) from public, anon;

grant execute on function public.admin_adjust_stock(uuid, numeric, text) to authenticated;
grant execute on function public.admin_record_mandi_purchase(text, date, jsonb, numeric, text, boolean) to authenticated;
grant execute on function public.admin_save_product(jsonb) to authenticated;
grant execute on function public.admin_set_product_flags(uuid, boolean, boolean) to authenticated;
grant execute on function public.save_store_settings(jsonb) to authenticated;
grant execute on function public.set_employee_duty(uuid, boolean) to authenticated;
grant execute on function public.admin_set_profile_active(uuid, boolean) to authenticated;
