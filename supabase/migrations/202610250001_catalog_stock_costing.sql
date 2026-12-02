-- Catalog, stock and inventory-costing columns.
--
-- Money stays in numeric columns; quantities use numeric(10,3) so grams
-- (0.001 kg) can be represented exactly. Weighted-average cost is stored on
-- products and snapshotted into order items and stock movements.

alter table public.products
  add column if not exists min_order_qty numeric(10, 3) not null default 0
    check (min_order_qty >= 0),
  add column if not exists avg_cost numeric(12, 4) not null default 0
    check (avg_cost >= 0);

alter table public.mandi_purchases
  add column if not exists additional_expenses numeric(10, 2) not null default 0
    check (additional_expenses >= 0),
  add column if not exists client_request_id uuid;

create unique index if not exists mandi_purchases_client_request_key
  on public.mandi_purchases (client_request_id)
  where client_request_id is not null;

alter table public.mandi_purchase_items
  add column if not exists allocated_cost numeric(10, 2) not null default 0
    check (allocated_cost >= 0),
  add column if not exists landed_unit_cost numeric(12, 4) not null default 0
    check (landed_unit_cost >= 0);

alter table public.order_items
  add column if not exists unit_cost numeric(12, 4) not null default 0
    check (unit_cost >= 0);

alter table public.inventory_movements
  add column if not exists unit_cost numeric(12, 4) not null default 0
    check (unit_cost >= 0);

-- Prices are always per base unit. Older seed data used labels such as
-- "per kg" or "per 250 g" on a kg-priced product, which made the customer
-- price ambiguous. Normalise every weight/count label to its base unit.
update public.products
   set unit_label = unit::text
 where unit in ('kg', 'piece', 'bunch')
   and unit_label <> unit::text;

update public.products
   set unit_label = 'pack'
 where unit = 'pack'
   and trim(unit_label) = '';

-- Existing products need a sensible minimum order quantity. New products get
-- one from the admin form (and the RPC defaults it to the step).
update public.products
   set min_order_qty = case
     when unit = 'kg' then greatest(step, 0.25)
     else greatest(step, 1)
   end
 where min_order_qty = 0;
