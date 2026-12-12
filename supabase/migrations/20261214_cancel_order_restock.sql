-- Customer self-service order cancellation that restocks inventory.
-- SECURITY DEFINER: customers lack `orders/manage` so cannot update orders directly.
create or replace function public.cancel_order(
  p_order_id uuid, p_user_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_status text;
  v_stock_after integer;
  v_variant_id uuid;
  v_quantity integer;
begin
  select user_id, status into v_user_id, v_status
  from public.orders where order_id = p_order_id;
  if not found then raise exception 'Order not found.'; end if;
  if v_user_id <> p_user_id then raise exception 'Not your order.'; end if;
  if v_status not in ('Pending','Processing') then raise exception 'Order cannot be cancelled.'; end if;

  update public.orders set status = 'Cancelled' where order_id = p_order_id;

  for v_variant_id, v_quantity in
    select variant_id, quantity from public.order_items where order_id = p_order_id
  loop
    update public.inventory
    set stock_quantity = stock_quantity + v_quantity
    where variant_id = v_variant_id
    returning stock_quantity into v_stock_after;

    insert into public.inventory_movements (
      variant_id, movement_type, quantity, stock_after, order_id, created_by, notes
    )
    values (
      v_variant_id, 'Stock In', v_quantity, v_stock_after,
      p_order_id, p_user_id,
      'Restock from cancelled order #' || p_order_id
    );
  end loop;
end $$;

grant execute on function public.cancel_order(uuid, uuid) to authenticated;
