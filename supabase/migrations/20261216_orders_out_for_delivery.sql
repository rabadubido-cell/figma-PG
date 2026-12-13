-- Allow the "Out for Delivery" order status that the admin UI and
-- update_order_status RPC already support. The original CHECK omitted it,
-- so updates were rejected by the table constraint.
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('Pending', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'));
