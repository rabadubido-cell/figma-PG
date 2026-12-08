-- QA-09: Online Orders module — RBAC grants + RLS alignment
-- Run in Supabase SQL Editor (service_role).

-- 1. Grant orders module permissions in role_permissions (single source of truth for RBAC).
insert into public.role_permissions (role, module, action) values
  ('super_admin', 'orders', 'view'),
  ('super_admin', 'orders', 'manage'),
  ('beauty_admin', 'orders', 'view'),
  ('beauty_admin', 'orders', 'manage'),
  ('beauty_staff', 'orders', 'view'),
  ('beauty_staff', 'orders', 'manage')
on conflict (role, module, action) do nothing;

-- 2. Align orders-related RLS policies to the orders module so data-level
--    enforcement matches the frontend route guards (orders view / manage).
drop policy if exists orders_select on public.orders;
drop policy if exists orders_admin_update on public.orders;
drop policy if exists order_items_select on public.order_items;
drop policy if exists payments_select on public.payments;

create policy orders_select on public.orders for select to authenticated
using ((user_id = auth.uid() and public.is_customer()) or public.has_permission('orders', 'view'));

create policy orders_admin_update on public.orders for update to authenticated
using (public.has_permission('orders', 'manage')) with check (public.has_permission('orders', 'manage'));

create policy order_items_select on public.order_items for select to authenticated
using (exists (select 1 from public.orders o where o.order_id = order_id and ((o.user_id = auth.uid() and public.is_customer()) or public.has_permission('orders', 'view'))));

create policy payments_select on public.payments for select to authenticated
using (exists (select 1 from public.orders o where o.order_id = order_id and ((o.user_id = auth.uid() and public.is_customer()) or public.has_permission('orders', 'view'))));

-- Verify grants
select role, module, action from public.role_permissions where module = 'orders' order by role, action;
