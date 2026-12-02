-- Online card/UPI/netbanking payments through Razorpay.
--
-- Kept in its own migration so the new enum value is committed before any
-- function or policy references it.
alter type public.payment_method add value if not exists 'razorpay';
