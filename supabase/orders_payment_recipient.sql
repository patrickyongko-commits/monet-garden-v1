-- Paid / Unpaid for florist orders. Run once in Supabase SQL Editor.
alter table public.orders add column if not exists payment_status text not null default 'unpaid';
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check check (payment_status in ('paid','unpaid'));
-- Orders already Delivered / Collected are treated as paid; change any that are not.
update public.orders set payment_status = 'paid' where status = 'delivered_collected';

-- Delivery recipient (who receives the flowers), when different from the customer.
alter table public.orders add column if not exists recipient_name text;
alter table public.orders add column if not exists recipient_phone text;
