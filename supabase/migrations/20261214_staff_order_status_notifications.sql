-- Staff are only alerted on order insert today; order status changes (cancel,
-- ship, deliver) only notified the customer. Fan those out to admins/staff too.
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
