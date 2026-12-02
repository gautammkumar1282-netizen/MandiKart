-- Sabzi core schema. Run with the Supabase CLI or the SQL editor.
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create type public.user_role as enum ('customer', 'admin', 'delivery');
create type public.product_unit as enum ('kg', 'piece', 'bunch', 'pack');
create type public.order_status as enum (
  'placed', 'confirmed', 'packed', 'assigned', 'picked_up',
  'out_for_delivery', 'delivered', 'cancelled'
);
create type public.payment_method as enum ('cod', 'upi');
create type public.payment_status as enum ('pending', 'paid', 'refund_pending', 'refunded');
create type public.stock_movement_type as enum ('mandi_purchase', 'adjustment', 'order', 'cancellation');
create type public.expense_category as enum ('transport', 'packaging', 'salaries', 'rent', 'utilities', 'other');
create type public.pay_model as enum ('per_delivery', 'fixed_salary', 'commission');
create type public.order_actor as enum ('customer', 'admin', 'delivery', 'system');

create sequence public.order_number_seq as bigint start with 1001;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'customer',
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text check (phone is null or phone ~ '^[6-9][0-9]{9}$'),
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_phone_key on public.profiles (phone) where phone is not null;
create unique index profiles_email_key on public.profiles (lower(email)) where email is not null;
create index profiles_role_idx on public.profiles (role) where is_active;

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  label text not null check (char_length(trim(label)) between 1 and 40),
  contact_name text not null check (char_length(trim(contact_name)) between 1 and 100),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  line1 text not null check (char_length(trim(line1)) between 1 and 180),
  line2 text,
  landmark text,
  city text not null check (char_length(trim(city)) between 1 and 80),
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index addresses_customer_idx on public.addresses (customer_id, is_default desc, created_at);
create unique index addresses_one_default_idx on public.addresses (customer_id) where is_default;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  hindi_name text not null,
  description text not null default '',
  image text not null,
  accent text not null default 'brand',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  hindi_name text not null,
  category_id uuid not null references public.categories (id) on delete restrict,
  description text not null default '',
  image text not null,
  price numeric(10, 2) not null check (price > 0),
  mrp numeric(10, 2) check (mrp is null or mrp > 0),
  unit public.product_unit not null,
  unit_label text not null,
  step numeric(10, 3) not null check (step > 0),
  stock_qty numeric(10, 3) not null default 0 check (stock_qty >= 0),
  low_stock_threshold numeric(10, 3) not null default 5 check (low_stock_threshold >= 0),
  is_available boolean not null default true,
  is_featured boolean not null default false,
  is_archived boolean not null default false,
  origin text not null default '',
  storage_tip text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_category_idx on public.products (category_id, name);
create index products_shop_idx on public.products (is_archived, is_available, is_featured);

create table public.store_settings (
  id boolean primary key default true check (id),
  store_name text not null,
  tagline text not null,
  phone text not null,
  email text not null,
  address text not null,
  city text not null,
  opening_hours text not null,
  upi_id text not null,
  is_accepting_orders boolean not null default true,
  delivery_radius_km numeric(5, 2) not null default 8 check (delivery_radius_km > 0),
  delivery_fee numeric(10, 2) not null default 19 check (delivery_fee >= 0),
  free_delivery_threshold numeric(10, 2) not null default 299 check (free_delivery_threshold >= 0),
  serviceable_pincodes text[] not null default '{}',
  delivery_estimate text not null default '30-45 min',
  updated_at timestamptz not null default now()
);

create table public.delivery_employees (
  id uuid primary key references public.profiles (id) on delete cascade,
  name text not null,
  phone text not null unique check (phone ~ '^[6-9][0-9]{9}$'),
  vehicle text not null default '',
  is_active boolean not null default true,
  is_on_duty boolean not null default false,
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.delivery_compensation (
  employee_id uuid primary key references public.delivery_employees (id) on delete cascade,
  pay_model public.pay_model not null default 'per_delivery',
  pay_rate numeric(10, 2) not null default 0 check (pay_rate >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid not null references public.profiles (id) on delete restrict,
  address_id uuid references public.addresses (id) on delete set null,
  address_snapshot jsonb not null,
  customer_name text not null,
  customer_phone text not null,
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  delivery_fee numeric(10, 2) not null check (delivery_fee >= 0),
  total numeric(10, 2) not null check (total = subtotal + delivery_fee),
  payment_method public.payment_method not null,
  payment_status public.payment_status not null default 'pending',
  status public.order_status not null default 'placed',
  assigned_employee_id uuid references public.delivery_employees (id) on delete set null,
  assigned_at timestamptz,
  picked_up_at timestamptz,
  out_for_delivery_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  customer_note text,
  upi_reference text,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_rider_idx on public.orders (assigned_employee_id, status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  name text not null,
  hindi_name text not null,
  image text not null,
  unit public.product_unit not null,
  unit_label text not null,
  unit_price numeric(10, 2) not null check (unit_price > 0),
  quantity numeric(10, 3) not null check (quantity > 0),
  line_total numeric(10, 2) not null check (line_total = round(unit_price * quantity, 2)),
  created_at timestamptz not null default now(),
  unique (order_id, product_id)
);

create index order_items_order_idx on public.order_items (order_id);

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  status public.order_status not null,
  note text not null default '',
  actor public.order_actor not null,
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index order_events_order_idx on public.order_events (order_id, created_at);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  method public.payment_method not null,
  status public.payment_status not null default 'pending',
  amount numeric(10, 2) not null check (amount >= 0),
  upi_reference text,
  verified_by uuid references public.profiles (id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_otp_secrets (
  order_id uuid primary key references public.orders (id) on delete cascade,
  otp_hash text not null,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now()
);

create table public.order_otps (
  order_id uuid primary key references public.orders (id) on delete cascade,
  otp_code text not null check (otp_code ~ '^[0-9]{6}$'),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now()
);

create table public.delivery_assignments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  employee_id uuid not null references public.delivery_employees (id) on delete restrict,
  assigned_by uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz not null default now(),
  picked_up_at timestamptz,
  out_for_delivery_at timestamptz,
  delivered_at timestamptz,
  released_at timestamptz
);

create index delivery_assignments_order_idx on public.delivery_assignments (order_id, assigned_at desc);
create index delivery_assignments_active_idx on public.delivery_assignments (employee_id, order_id) where released_at is null;

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete restrict,
  movement_type public.stock_movement_type not null,
  quantity numeric(10, 3) not null check (quantity <> 0),
  note text not null default '',
  order_id uuid references public.orders (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index inventory_movements_product_idx on public.inventory_movements (product_id, created_at desc);

create table public.mandi_purchases (
  id uuid primary key default gen_random_uuid(),
  supplier text not null,
  purchase_date date not null,
  transport_cost numeric(10, 2) not null default 0 check (transport_cost >= 0),
  notes text not null default '',
  total_cost numeric(10, 2) not null check (total_cost >= 0),
  applied_to_inventory boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.mandi_purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.mandi_purchases (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  product_name text not null,
  quantity numeric(10, 3) not null check (quantity > 0),
  unit_label text not null,
  unit_cost numeric(10, 2) not null check (unit_cost >= 0),
  line_total numeric(10, 2) not null check (line_total = round(quantity * unit_cost, 2))
);

create index mandi_purchase_items_purchase_idx on public.mandi_purchase_items (purchase_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null,
  category public.expense_category not null,
  description text not null,
  amount numeric(10, 2) not null check (amount > 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index expenses_date_idx on public.expenses (expense_date desc);

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
for each row execute function private.touch_updated_at();
create trigger addresses_touch before update on public.addresses
for each row execute function private.touch_updated_at();
create trigger categories_touch before update on public.categories
for each row execute function private.touch_updated_at();
create trigger products_touch before update on public.products
for each row execute function private.touch_updated_at();
create trigger settings_touch before update on public.store_settings
for each row execute function private.touch_updated_at();
create trigger employees_touch before update on public.delivery_employees
for each row execute function private.touch_updated_at();
create trigger compensation_touch before update on public.delivery_compensation
for each row execute function private.touch_updated_at();
create trigger orders_touch before update on public.orders
for each row execute function private.touch_updated_at();
create trigger payments_touch before update on public.payments
for each row execute function private.touch_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, role, full_name, phone, email)
  values (
    new.id,
    'customer',
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Customer'
    ),
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '\D', '', 'g'), ''),
    nullif(lower(new.email), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

create or replace function private.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role'
     or (
       auth.role() is null
       and session_user in ('postgres', 'service_role', 'supabase_admin')
     )
     or current_setting('sabzi.allow_profile_admin_change', true) = 'on'
  then
    return new;
  end if;

  if new.id <> old.id or new.created_at <> old.created_at then
    raise exception 'Profile identity fields cannot be changed.' using errcode = '42501';
  end if;
  if new.role <> old.role then
    raise exception 'Role changes must be made by an administrator.' using errcode = '42501';
  end if;
  if new.is_active <> old.is_active then
    raise exception 'Account status can only be changed by an administrator.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_fields before update on public.profiles
for each row execute function private.protect_profile_fields();

create or replace function private.prepare_address()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and new.customer_id <> auth.uid() and not public.is_admin() then
    raise exception 'Addresses can only be changed by their owner.';
  end if;
  if not exists (
    select 1 from public.store_settings s
    where new.pincode = any (s.serviceable_pincodes)
  ) then
    raise exception 'That pincode is outside the current delivery area.';
  end if;
  if tg_op = 'INSERT' and not exists (
    select 1 from public.addresses a where a.customer_id = new.customer_id
  ) then
    new.is_default := true;
  end if;
  if new.is_default then
    update public.addresses
       set is_default = false
     where customer_id = new.customer_id
       and id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
       and is_default;
  end if;
  return new;
end;
$$;

create trigger addresses_prepare before insert or update on public.addresses
for each row execute function private.prepare_address();

create or replace function private.restore_default_address()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.is_default then
    update public.addresses
       set is_default = true
     where id = (
       select id from public.addresses
        where customer_id = old.customer_id
        order by created_at
        limit 1
     );
  end if;
  return old;
end;
$$;

create trigger addresses_restore_default after delete on public.addresses
for each row execute function private.restore_default_address();

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

create or replace function public.is_delivery()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'delivery' and is_active
  );
$$;

create or replace function public.is_assigned_to_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.delivery_assignments da
     where da.order_id = p_order_id
       and da.employee_id = auth.uid()
       and da.released_at is null
  );
$$;

create or replace function public.order_belongs_to_customer(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order_id and o.customer_id = auth.uid()
  );
$$;

create or replace function public.can_view_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
      or public.order_belongs_to_customer(p_order_id)
      or public.is_assigned_to_order(p_order_id);
$$;

create or replace function public.customer_can_view_employee(p_employee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.delivery_assignments da
      join public.orders o on o.id = da.order_id
     where da.employee_id = p_employee_id
       and o.customer_id = auth.uid()
  );
$$;

create or replace function private.assert_admin()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.' using errcode = '42501';
  end if;
end;
$$;

create or replace function private.assert_delivery()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_delivery() then
    raise exception 'Delivery access is required.' using errcode = '42501';
  end if;
end;
$$;

create or replace function private.assert_order_transition_phase(
  p_from public.order_status,
  p_to public.order_status
)
returns void
language plpgsql
immutable
as $$
begin
  if not (
    (p_from = 'placed' and p_to = 'confirmed')
    or (p_from = 'confirmed' and p_to = 'packed')
  ) then
    raise exception 'That status change is not allowed from the current state.';
  end if;
end;
$$;

grant execute on function public.is_active_user() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_delivery() to anon, authenticated;
grant execute on function public.is_assigned_to_order(uuid) to authenticated;
grant execute on function public.order_belongs_to_customer(uuid) to authenticated;
grant execute on function public.can_view_order(uuid) to authenticated;
grant execute on function public.customer_can_view_employee(uuid) to authenticated;
