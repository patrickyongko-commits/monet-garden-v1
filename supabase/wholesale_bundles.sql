-- Local wholesale bundles: mark any delivery as wholesale, local or outstation.
alter table public.wholesale_orders add column if not exists is_wholesale boolean not null default false;
-- Every outstation delivery is wholesale bundles.
update public.wholesale_orders set is_wholesale = true where sales_area = 'outstation';
