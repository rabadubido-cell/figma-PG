-- Admin/staff order + catalog operations that the client cannot do directly
-- under RLS (customers can only touch their own cart/order rows).

-- Update an order's status. Admin/staff only.
create or replace function public.update_order_status(p_order_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role from public.profiles where user_id = auth.uid();
  if v_role is null or v_role = 'customer' then
    raise exception 'Not authorized to update order status.';
  end if;
  if p_status not in ('Pending','Processing','Shipped','Out for Delivery','Delivered','Cancelled') then
    raise exception 'Invalid order status: %', p_status;
  end if;
  update public.orders set status = p_status where order_id = p_order_id;
end $$;

grant execute on function public.update_order_status(uuid, text) to authenticated;

-- Remove a product's variants from every customer's cart (used when a product
-- is archived so ordered/removed items don't linger or get checked out).
create or replace function public.clear_cart_items_for_variants(p_variant_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role from public.profiles where user_id = auth.uid();
  if v_role is null or v_role = 'customer' then
    raise exception 'Not authorized to clear cart items.';
  end if;
  if p_variant_ids is null or array_length(p_variant_ids, 1) is null then
    return;
  end if;
  delete from public.cart_items where variant_id = any(p_variant_ids);
end $$;

grant execute on function public.clear_cart_items_for_variants(uuid[]) to authenticated;
