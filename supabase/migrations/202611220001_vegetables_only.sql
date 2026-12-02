-- The shop now sells vegetables only. The soya and meat shelves stay in the
-- database for history but are hidden from the storefront, and their products
-- are archived so they cannot be ordered.
--
-- Re-enable a shelf with:
--   update public.categories set is_active = true where slug = 'soya-products';
-- and restore its products from the owner's Archived tab.

begin;

update public.categories
   set is_active = false
 where slug in ('soya-products', 'meat');

update public.products
   set is_archived = true,
       is_available = false
 where category_id in (
   select id from public.categories where slug in ('soya-products', 'meat')
 );

update public.store_settings
   set tagline = 'Fresh vegetables at your door'
 where tagline = 'Fresh vegetables, soya and meat at your door';

commit;
