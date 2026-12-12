-- Notification system.
-- Admin/staff receive operational alerts (new orders, manual stock movements,
-- purchase orders). Customers receive their own order status / delivery
-- notifications (stored now; customer-facing UI is separate).

create table if not exists public.notifications (
  notification_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  data jsonb not null default '{}'::jsonb,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_id_idx on public.notifications(user_id);
create index if not exists notifications_created_at_idx on public.notifications(created_at desc);
create index if not exists notifications_unread_idx on public.notifications(user_id) where read = false;

alter table public.notifications enable row level security;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Stream new rows to subscribed clients. Wrapped so a missing publication
-- never aborts the rest of the migration (triggers still get created; rows
-- are still stored and shown on next load without realtime).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
exception when others then
  raise notice 'Could not add notifications to supabase_realtime: %', sqlerrm;
end $$;

-- Fan a notification out to every active admin/staff account (any non-customer).
create or replace function public.notify_staff(
  p_type text, p_title text, p_message text, p_data jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (user_id, type, title, message, data)
  select p.user_id, p_type, p_title, p_message, coalesce(p_data, '{}'::jsonb)
  from public.profiles p
  where p.role <> 'customer';
end $$;

-- New online order -> admins/staff.
create or replace function public.notify_on_order_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_staff(
    'new_order',
    'New Order #' || coalesce(new.order_no, left(new.order_id::text, 8)),
    'A new online order was placed worth ₱' || coalesce(new.total_amount, 0) || '.',
    jsonb_build_object(
      'order_id', new.order_id,
      'order_no', new.order_no,
      'total_amount', new.total_amount,
      'status', new.status
    )
  );
  return new;
end $$;

drop trigger if exists trg_notify_order_insert on public.orders;
create trigger trg_notify_order_insert after insert on public.orders
  for each row execute function public.notify_on_order_insert();

-- Order status change -> the order's customer.
create or replace function public.notify_on_order_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_no text := coalesce(new.order_no, left(new.order_id::text, 8));
begin
  if new.status is distinct from old.status then
    insert into public.notifications (user_id, type, title, message, data)
    values (
      new.user_id, 'order_status_updated',
      'Order #' || v_no || ' updated',
      'Your order status is now ' || new.status || '.',
      jsonb_build_object('order_id', new.order_id, 'order_no', new.order_no, 'status', new.status)
    );

    if new.status = 'Delivered' then
      insert into public.notifications (user_id, type, title, message, data)
      values (
        new.user_id, 'order_delivered',
        'Order #' || v_no || ' delivered',
        'Your order has been delivered. Thank you for shopping with P&G Beauty!',
        jsonb_build_object('order_id', new.order_id, 'order_no', new.order_no)
      );
    end if;

    -- Also alert admins/staff whenever an order status changes (cancel, ship, etc.).
    perform public.notify_staff(
      'order_status_updated',
      'Order #' || v_no || ' status changed',
      'Order #' || v_no || ' status is now ' || coalesce(new.status, '(unknown)') || '.',
      jsonb_build_object(
        'order_id', new.order_id,
        'order_no', new.order_no,
        'status', new.status,
        'previous_status', old.status
      )
    );
  end if;
  return new;
end $$;

drop trigger if exists trg_notify_order_status on public.orders;
create trigger trg_notify_order_status after update on public.orders
  for each row execute function public.notify_on_order_status();

-- Manual stock movement -> admins/staff. Movements auto-created by customer
-- orders or PO receipts are skipped (covered by their own notifications).
create or replace function public.notify_on_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_product text;
  v_label text;
begin
  if new.order_id is not null or new.purchase_order_id is not null then
    return new;
  end if;

  select coalesce(pr.name, 'Product'), coalesce(pv.size, 'Standard')
    into v_product, v_label
  from public.product_variants pv
  left join public.products pr on pr.product_id = pv.product_id
  where pv.variant_id = new.variant_id;

  perform public.notify_staff(
    'stock_movement',
    'Stock ' || coalesce(new.movement_type, 'movement') || ': ' || coalesce(v_product, 'product'),
    coalesce(new.movement_type, 'Stock movement') || ' of ' || coalesce(new.quantity, 0)
      || ' unit(s) for ' || coalesce(v_product, 'product') || ' (' || coalesce(v_label, 'Standard') || ').',
    jsonb_build_object(
      'movement_id', new.movement_id,
      'variant_id', new.variant_id,
      'movement_type', new.movement_type,
      'quantity', new.quantity,
      'stock_after', new.stock_after
    )
  );
  return new;
end $$;

drop trigger if exists trg_notify_stock_movement on public.inventory_movements;
create trigger trg_notify_stock_movement after insert on public.inventory_movements
  for each row execute function public.notify_on_stock_movement();

-- New purchase order -> admins/staff.
create or replace function public.notify_on_purchase_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_supplier text;
begin
  select name into v_supplier from public.suppliers where supplier_id = new.supplier_id;
  perform public.notify_staff(
    'purchase_order',
    'Purchase order ' || coalesce(new.po_no, left(new.purchase_order_id::text, 8)) || ' created',
    'A purchase order was created' || coalesce(' for ' || v_supplier, '') || '.',
    jsonb_build_object(
      'purchase_order_id', new.purchase_order_id,
      'po_no', new.po_no,
      'supplier_id', new.supplier_id,
      'status', new.status
    )
  );
  return new;
end $$;

drop trigger if exists trg_notify_purchase_insert on public.purchase_orders;
create trigger trg_notify_purchase_insert after insert on public.purchase_orders
  for each row execute function public.notify_on_purchase_insert();

-- Purchase order received -> admins/staff.
create or replace function public.notify_on_purchase_received()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_supplier text;
begin
  if new.status = 'Received' and old.status is distinct from 'Received' then
    select name into v_supplier from public.suppliers where supplier_id = new.supplier_id;
    perform public.notify_staff(
      'purchase_order_received',
      'Purchase order ' || coalesce(new.po_no, left(new.purchase_order_id::text, 8)) || ' received',
      'Stock from ' || coalesce(v_supplier, 'supplier') || ' was received and added to inventory.',
      jsonb_build_object(
        'purchase_order_id', new.purchase_order_id,
        'po_no', new.po_no,
        'supplier_id', new.supplier_id
      )
    );
  end if;
  return new;
end $$;

drop trigger if exists trg_notify_purchase_received on public.purchase_orders;
create trigger trg_notify_purchase_received after update on public.purchase_orders
  for each row execute function public.notify_on_purchase_received();
