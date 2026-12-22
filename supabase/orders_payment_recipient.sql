-- Paid / Unpaid for florist orders. Run in Supabase SQL Editor of project mluseqeulghzaqmoxhkl.
alter table public.orders add column if not exists payment_status text not null default 'paid';
alter table public.orders alter column payment_status set default 'paid';
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check check (payment_status in ('paid','unpaid'));
-- Safe to re-run. To mark all existing orders paid, run ONCE separately (never again, it overwrites Unpaid):
--   update public.orders set payment_status = 'paid';

-- Delivery recipient (who receives the flowers), when different from the customer.
alter table public.orders add column if not exists recipient_name text;
alter table public.orders add column if not exists recipient_phone text;

-- Local delivery records: their own address, recipient and time (filled from the pasted Delivery Form).
alter table public.wholesale_orders add column if not exists address text;
alter table public.wholesale_orders add column if not exists recipient_name text;
alter table public.wholesale_orders add column if not exists recipient_phone text;
alter table public.wholesale_orders add column if not exists time_from text;
alter table public.wholesale_orders add column if not exists time_to text;

-- Up to 3 reference images per order (reference_image_url keeps the first one).
alter table public.orders add column if not exists reference_images text[];
