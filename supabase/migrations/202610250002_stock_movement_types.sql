-- New movement types are added in their own migration so the enum values are
-- committed before any function uses them.
alter type public.stock_movement_type add value if not exists 'spoilage';
alter type public.stock_movement_type add value if not exists 'return';
