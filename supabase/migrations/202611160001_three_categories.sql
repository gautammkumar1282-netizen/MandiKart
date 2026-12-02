-- The catalogue is organised into three top-level categories:
--   vegetables, soya products and meat.
--
-- The original seed data used four vegetable sub-categories. Every product that
-- pointed at one of them moves to the single "Vegetables" category before the
-- sub-categories are removed (products.category_id is ON DELETE RESTRICT).

begin;

insert into public.categories (id, slug, name, hindi_name, description, image, accent, sort_order, is_active)
values
  (
    '11111111-1111-4111-8111-111111111101',
    'vegetables',
    'Vegetables',
    'सब्ज़ियाँ',
    'Fresh vegetables from the mandi — leafy greens, roots and everyday sabzi.',
    '/images/veg-assorted.jpg',
    'brand',
    1,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111105',
    'soya-products',
    'Soya products',
    'सोया उत्पाद',
    'Soya chunks, granules, tofu and other plant-protein staples.',
    '/images/category-soya.jpg',
    'amber',
    2,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111106',
    'meat',
    'Meat',
    'मीट',
    'Fresh chicken, mutton and fish, cut to order.',
    '/images/category-meat.jpg',
    'tomato',
    3,
    true
  )
on conflict (id) do update set
  slug = excluded.slug,
  name = excluded.name,
  hindi_name = excluded.hindi_name,
  description = excluded.description,
  image = excluded.image,
  accent = excluded.accent,
  sort_order = excluded.sort_order,
  is_active = true,
  updated_at = now();

-- Retired vegetable sub-categories: move their products to "Vegetables" first.
update public.products
   set category_id = '11111111-1111-4111-8111-111111111101',
       updated_at = now()
 where category_id in (
   '11111111-1111-4111-8111-111111111102',
   '11111111-1111-4111-8111-111111111103',
   '11111111-1111-4111-8111-111111111104'
 );

delete from public.categories
 where id in (
   '11111111-1111-4111-8111-111111111102',
   '11111111-1111-4111-8111-111111111103',
   '11111111-1111-4111-8111-111111111104'
 );

update public.store_settings
   set tagline = 'Fresh vegetables, soya and meat at your door',
       updated_at = now()
 where id = true;

commit;
