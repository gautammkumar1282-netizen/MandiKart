-- Row level security. Writes that affect money, stock, roles, payments, OTPs
-- or order state are only available through the RPCs in the previous files.

revoke all on all tables in schema public from anon, authenticated;

alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.store_settings enable row level security;
alter table public.delivery_employees enable row level security;
alter table public.delivery_compensation enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.payments enable row level security;
alter table public.order_otp_secrets enable row level security;
alter table public.order_otps enable row level security;
alter table public.delivery_assignments enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.mandi_purchases enable row level security;
alter table public.mandi_purchase_items enable row level security;
alter table public.expenses enable row level security;

create policy profiles_select_own_or_admin on public.profiles
for select to authenticated
using (id = auth.uid() or public.is_admin());

create policy profiles_update_own on public.profiles
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy addresses_select_own_or_admin on public.addresses
for select to authenticated
using (customer_id = auth.uid() or public.is_admin());

create policy addresses_insert_own on public.addresses
for insert to authenticated
with check (customer_id = auth.uid());

create policy addresses_update_own on public.addresses
for update to authenticated
using (customer_id = auth.uid())
with check (customer_id = auth.uid());

create policy addresses_delete_own on public.addresses
for delete to authenticated
using (customer_id = auth.uid());

create policy categories_public_read on public.categories
for select to anon, authenticated
using (is_active or public.is_admin());

create policy products_public_read on public.products
for select to anon, authenticated
using (not is_archived or public.is_admin());

create policy settings_public_read on public.store_settings
for select to anon, authenticated
using (true);

create policy orders_select_visible on public.orders
for select to authenticated
using (public.can_view_order(id));

create policy order_items_select_visible on public.order_items
for select to authenticated
using (public.can_view_order(order_id));

create policy order_events_select_visible on public.order_events
for select to authenticated
using (public.can_view_order(order_id));

create policy payments_select_visible on public.payments
for select to authenticated
using (public.can_view_order(order_id));

create policy order_otps_select_customer on public.order_otps
for select to authenticated
using (public.order_belongs_to_customer(order_id));

create policy delivery_assignments_select_visible on public.delivery_assignments
for select to authenticated
using (
  (employee_id = auth.uid() and released_at is null)
  or public.is_admin()
  or public.order_belongs_to_customer(order_id)
);

create policy delivery_employees_select_visible on public.delivery_employees
for select to authenticated
using (
  id = auth.uid()
  or public.is_admin()
  or public.customer_can_view_employee(id)
);

create policy delivery_compensation_select_own_or_admin on public.delivery_compensation
for select to authenticated
using (employee_id = auth.uid() or public.is_admin());

create policy inventory_movements_admin_read on public.inventory_movements
for select to authenticated
using (public.is_admin());

create policy mandi_purchases_admin_read on public.mandi_purchases
for select to authenticated
using (public.is_admin());

create policy mandi_items_admin_read on public.mandi_purchase_items
for select to authenticated
using (public.is_admin());

create policy expenses_admin_read on public.expenses
for select to authenticated
using (public.is_admin());

create policy expenses_admin_insert on public.expenses
for insert to authenticated
with check (public.is_admin());

create policy expenses_admin_update on public.expenses
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy expenses_admin_delete on public.expenses
for delete to authenticated
using (public.is_admin());

grant select on public.categories, public.products, public.store_settings
  to anon, authenticated;
grant select on public.profiles, public.addresses, public.orders, public.order_items,
  public.order_events, public.payments, public.order_otps, public.delivery_assignments,
  public.delivery_employees, public.delivery_compensation, public.inventory_movements,
  public.mandi_purchases, public.mandi_purchase_items, public.expenses
  to authenticated;
grant update (full_name, phone, email) on public.profiles to authenticated;
grant insert, update, delete on public.addresses to authenticated;
grant insert, update, delete on public.expenses to authenticated;

revoke all on public.order_otp_secrets from anon, authenticated;
