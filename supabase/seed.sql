insert into public.store_settings (
  id,
  store_name,
  tagline,
  phone,
  email,
  address,
  city,
  opening_hours,
  upi_id,
  is_accepting_orders,
  delivery_radius_km,
  delivery_fee,
  free_delivery_threshold,
  serviceable_pincodes,
  delivery_estimate
)
values (
  true,
  'MandiKart',
  'Roz ka fresh, ghar tak!',
  '9876543210',
  'hello@sabzi.test',
  'Shop 4, Rajnagar Extension Market, Ghaziabad',
  'Ghaziabad',
  '7:00 am - 9:00 pm',
  'sabzi@demo.upi',
  true,
  8,
  30,
  200,
  array['201001', '201002', '201003', '201010', '201012', '201014', '201017'],
  '30-45 min'
)
on conflict (id) do update set
  store_name = excluded.store_name,
  tagline = excluded.tagline,
  phone = excluded.phone,
  email = excluded.email,
  address = excluded.address,
  city = excluded.city,
  opening_hours = excluded.opening_hours,
  upi_id = excluded.upi_id,
  delivery_radius_km = excluded.delivery_radius_km,
  delivery_fee = excluded.delivery_fee,
  free_delivery_threshold = excluded.free_delivery_threshold,
  serviceable_pincodes = excluded.serviceable_pincodes,
  delivery_estimate = excluded.delivery_estimate;

-- The shop currently sells vegetables only. The soya and meat categories from
-- earlier demo data are hidden below, and their products are archived.
insert into public.categories (id, slug, name, hindi_name, description, image, accent, sort_order)
values
  ('11111111-1111-4111-8111-111111111101', 'vegetables', 'Vegetables', 'सब्ज़ियाँ', 'Fresh vegetables from the mandi — leafy greens, roots and everyday sabzi.', '/images/veg-assorted.jpg', 'brand', 1)
on conflict (slug) do update set
  name = excluded.name,
  hindi_name = excluded.hindi_name,
  description = excluded.description,
  image = excluded.image,
  accent = excluded.accent,
  sort_order = excluded.sort_order,
  is_active = true;

insert into public.products (
  id, slug, name, hindi_name, category_id, description, image, price, mrp,
  unit, unit_label, step, stock_qty, low_stock_threshold, is_available,
  is_featured, is_archived, origin, storage_tip
)
values
  ('22222222-2222-4222-8222-222222222201', 'tomato', 'Tomato', 'टमाटर', '11111111-1111-4111-8111-111111111101', 'Firm, ripe tomatoes for curries, chutney and salads.', '/images/tomato.jpg', 42, 48, 'kg', 'kg', 0.25, 38, 6, true, true, false, 'Local farms, Ghaziabad', 'Store at room temperature away from direct sun.'),
  ('22222222-2222-4222-8222-222222222202', 'onion', 'Onion', 'प्याज़', '11111111-1111-4111-8111-111111111101', 'Everyday red onions with a strong, sweet bite.', '/images/onion.jpg', 34, 40, 'kg', 'kg', 0.25, 52, 8, true, true, false, 'Nashik, Maharashtra', 'Keep in a cool, dry, ventilated place.'),
  ('22222222-2222-4222-8222-222222222203', 'potato', 'Potato', 'आलू', '11111111-1111-4111-8111-111111111101', 'Smooth-skinned potatoes that hold their shape when cooked.', '/images/potato.jpg', 30, 36, 'kg', 'kg', 0.25, 60, 8, true, false, false, 'Satara, Maharashtra', 'Store in a dark, dry place; avoid refrigeration.'),
  ('22222222-2222-4222-8222-222222222204', 'spinach', 'Spinach', 'पालक', '11111111-1111-4111-8111-111111111101', 'Tender palak leaves, cleaned and bunched.', '/images/spinach.jpg', 22, 28, 'bunch', 'bunch', 1, 18, 5, true, true, false, 'Local farms, Ghaziabad', 'Refrigerate in a paper bag and use within 2 days.'),
  ('22222222-2222-4222-8222-222222222205', 'coriander', 'Coriander', 'धनिया', '11111111-1111-4111-8111-111111111101', 'Fragrant dhania for chutney and garnishing.', '/images/coriander.jpg', 15, 20, 'bunch', 'bunch', 1, 24, 6, true, false, false, 'Local farms, Ghaziabad', 'Trim stems and refrigerate wrapped in cloth.'),
  ('22222222-2222-4222-8222-222222222206', 'mint', 'Mint', 'पुदीना', '11111111-1111-4111-8111-111111111101', 'Fresh pudina with a bright, cooling aroma.', '/images/mint.jpg', 12, 15, 'bunch', 'bunch', 1, 16, 4, true, false, false, 'Local farms, Ghaziabad', 'Refrigerate with stems in a little water.'),
  ('22222222-2222-4222-8222-222222222207', 'carrot', 'Carrot', 'गाजर', '11111111-1111-4111-8111-111111111101', 'Sweet orange carrots for salad, juice and sabzi.', '/images/carrot.jpg', 46, 55, 'kg', 'kg', 0.25, 22, 5, true, false, false, 'Ooty, Tamil Nadu', 'Refrigerate in a sealed bag for up to a week.'),
  ('22222222-2222-4222-8222-222222222208', 'radish', 'Radish', 'मूली', '11111111-1111-4111-8111-111111111101', 'Crisp white mooli for salad and paratha.', '/images/radish.jpg', 28, 34, 'kg', 'kg', 0.25, 14, 4, true, false, false, 'Local farms, Ghaziabad', 'Separate leaves and refrigerate both.'),
  ('22222222-2222-4222-8222-222222222209', 'ginger', 'Ginger', 'अदरक', '11111111-1111-4111-8111-111111111101', 'Plump ginger with a sharp, warming flavour.', '/images/ginger.jpg', 80, 95, 'kg', 'kg', 0.25, 9, 3, true, false, false, 'Karnataka', 'Keep in a cool, dry place or freeze grated.'),
  ('22222222-2222-4222-8222-222222222210', 'garlic', 'Garlic', 'लहसुन', '11111111-1111-4111-8111-111111111101', 'Small, pungent garlic bulbs.', '/images/garlic.jpg', 70, 85, 'kg', 'kg', 0.25, 11, 3, true, false, false, 'Madhya Pradesh', 'Store loose in a dry, ventilated basket.'),
  ('22222222-2222-4222-8222-222222222211', 'green-beans', 'Green beans', 'फली', '11111111-1111-4111-8111-111111111101', 'Slender, tender beans for stir-fry and sabzi.', '/images/beans.jpg', 48, 56, 'kg', 'kg', 0.25, 17, 5, true, false, false, 'Local farms, Ghaziabad', 'Refrigerate and use within 3 days.'),
  ('22222222-2222-4222-8222-222222222212', 'okra', 'Okra', 'भिंडी', '11111111-1111-4111-8111-111111111101', 'Small bhindis that stay crisp when cooked.', '/images/okra.jpg', 40, 48, 'kg', 'kg', 0.25, 13, 4, true, false, false, 'Local farms, Ghaziabad', 'Keep dry and refrigerate; do not wash before storing.'),
  ('22222222-2222-4222-8222-222222222213', 'brinjal', 'Brinjal', 'बैंगन', '11111111-1111-4111-8111-111111111101', 'Glossy purple baingan for bharta and gravies.', '/images/brinjal.jpg', 36, 44, 'kg', 'kg', 0.25, 10, 4, true, false, false, 'Local farms, Ghaziabad', 'Store at room temperature and cook soon.'),
  ('22222222-2222-4222-8222-222222222214', 'cabbage', 'Cabbage', 'पत्ता गोभी', '11111111-1111-4111-8111-111111111101', 'Dense green cabbage for sabzi, salad and paratha.', '/images/cabbage.jpg', 26, 32, 'kg', 'kg', 0.5, 21, 5, true, false, false, 'Ooty, Tamil Nadu', 'Refrigerate whole; wrap cut pieces tightly.'),
  ('22222222-2222-4222-8222-222222222215', 'cauliflower', 'Cauliflower', 'फूलगोभी', '11111111-1111-4111-8111-111111111101', 'Tight, creamy florets with tender stems.', '/images/cauliflower.jpg', 38, 46, 'piece', 'piece', 1, 7, 3, true, true, false, 'Local farms, Ghaziabad', 'Refrigerate with the leaves on until cooking.'),
  ('22222222-2222-4222-8222-222222222216', 'capsicum', 'Capsicum', 'शिमला मिर्च', '11111111-1111-4111-8111-111111111101', 'Thick-walled green capsicum for quick stir-fries.', '/images/capsicum.jpg', 52, 62, 'kg', 'kg', 0.25, 12, 4, true, false, false, 'Karnataka', 'Refrigerate in a perforated bag.'),
  ('22222222-2222-4222-8222-222222222217', 'cucumber', 'Cucumber', 'खीरा', '11111111-1111-4111-8111-111111111101', 'Cool, crunchy kheera for salads and raita.', '/images/cucumber.jpg', 32, 40, 'kg', 'kg', 0.25, 19, 5, true, false, false, 'Local farms, Ghaziabad', 'Refrigerate and use within 4 days.'),
  ('22222222-2222-4222-8222-222222222218', 'green-peas', 'Green peas', 'हरी मटर', '11111111-1111-4111-8111-111111111101', 'Sweet shelled peas for matar paneer and pulao.', '/images/peas.jpg', 90, 110, 'kg', 'kg', 0.25, 6, 3, true, true, false, 'Himachal Pradesh', 'Refrigerate in a covered container and use quickly.'),
  ('22222222-2222-4222-8222-222222222219', 'broccoli', 'Broccoli', 'ब्रोकली', '11111111-1111-4111-8111-111111111101', 'Compact green florets, ready for steaming or roasting.', '/images/broccoli.jpg', 68, 80, 'piece', 'piece', 1, 5, 3, true, false, false, 'Ooty, Tamil Nadu', 'Refrigerate in an open bag; use within 3 days.'),
  ('22222222-2222-4222-8222-222222222220', 'sweet-corn', 'Sweet corn', 'स्वीट कॉर्न', '11111111-1111-4111-8111-111111111101', 'Juicy golden corn cobs for bhutta and salads.', '/images/corn.jpg', 28, 35, 'piece', 'piece', 1, 15, 4, true, false, false, 'Karnataka', 'Refrigerate and cook within 2 days.'),
  ('22222222-2222-4222-8222-222222222221', 'lemon', 'Lemon', 'नींबू', '11111111-1111-4111-8111-111111111101', 'Thin-skinned lemons with plenty of juice.', '/images/lemon.jpg', 20, 25, 'piece', 'piece', 1, 30, 8, true, false, false, 'Aurangabad, Maharashtra', 'Refrigerate for longer shelf life.'),
  ('22222222-2222-4222-8222-222222222222', 'seasonal-veg-box', 'Seasonal veg box', 'मौसमी सब्ज़ी बॉक्स', '11111111-1111-4111-8111-111111111101', 'A rotating 2 kg mix of the best vegetables this week.', '/images/veg-assorted.jpg', 249, 299, 'pack', '2 kg box', 1, 8, 3, true, true, false, 'Mixed local farms', 'Refrigerate greens first; keep roots cool and dry.')
on conflict (slug) do update set
  name = excluded.name,
  hindi_name = excluded.hindi_name,
  category_id = excluded.category_id,
  description = excluded.description,
  image = excluded.image,
  price = excluded.price,
  mrp = excluded.mrp,
  unit = excluded.unit,
  unit_label = excluded.unit_label,
  step = excluded.step,
  stock_qty = excluded.stock_qty,
  low_stock_threshold = excluded.low_stock_threshold,
  is_available = excluded.is_available,
  is_featured = excluded.is_featured,
  origin = excluded.origin,
  storage_tip = excluded.storage_tip;

-- Seed rows do not specify a minimum order quantity; derive a sensible one
-- from the pack step for any product that still has the default zero.
update public.products
   set min_order_qty = case
     when unit = 'kg' then greatest(step, 0.25)
     else greatest(step, 1)
   end
 where min_order_qty = 0;

-- The shop currently sells vegetables only. Hide the soya and meat shelves and
-- archive any products left in them, so re-running this seed cannot bring the
-- old demo catalogue back into the storefront.
update public.categories
   set is_active = false
 where slug in ('soya-products', 'meat');

update public.products
   set is_archived = true,
       is_available = false
 where category_id in (
   select id from public.categories where slug in ('soya-products', 'meat')
 );
