-- Publish the workspace tables so the customer, owner and rider apps receive
-- live inserts, updates and deletes instead of waiting for a manual refresh.

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'profiles',
    'addresses',
    'expenses',
    'products',
    'categories',
    'store_settings',
    'order_items',
    'delivery_employees',
    'delivery_compensation',
    'mandi_purchases',
    'mandi_purchase_items',
    'inventory_movements',
    'delivery_locations'
  ] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- Expense rows are deleted from the ledger; full replica identity lets every
-- signed-in owner screen receive that delete event.
alter table public.expenses replica identity full;
