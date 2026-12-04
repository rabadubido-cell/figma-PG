-- Fix product CRUD: CASCADE FKs + RLS policies + permissions
-- Run this AFTER pdf_rbac.sql and purchase_management.sql

-- ─── 1. Add ON DELETE CASCADE to all FKs referencing products ─────────────────

alter table public.purchase_order_items
  drop constraint if exists purchase_order_items_product_id_fkey;

alter table public.purchase_order_items
  add constraint purchase_order_items_product_id_fkey
  foreign key (product_id)
  references public.products(product_id)
  on delete cascade;

alter table public.purchase_order_items
  drop constraint if exists purchase_order_items_variant_id_fkey;

alter table public.purchase_order_items
  add constraint purchase_order_items_variant_id_fkey
  foreign key (variant_id)
  references public.product_variants(variant_id)
  on delete cascade;

alter table public.order_items
  drop constraint if exists order_items_variant_id_fkey;

alter table public.order_items
  add constraint order_items_variant_id_fkey
  foreign key (variant_id)
  references public.product_variants(variant_id)
  on delete cascade;

alter table public.product_reviews
  drop constraint if exists product_reviews_product_id_fkey;

alter table public.product_reviews
  add constraint product_reviews_product_id_fkey
  foreign key (product_id)
  references public.products(product_id)
  on delete cascade;

alter table public.customer_product_interactions
  drop constraint if exists customer_product_interactions_product_id_fkey;

alter table public.customer_product_interactions
  add constraint customer_product_interactions_product_id_fkey
  foreign key (product_id)
  references public.products(product_id)
  on delete cascade;

alter table public.recommendations
  drop constraint if exists recommendations_product_id_fkey;

alter table public.recommendations
  add constraint recommendations_product_id_fkey
  foreign key (product_id)
  references public.products(product_id)
  on delete cascade;

alter table public.inventory
  drop constraint if exists inventory_variant_id_fkey;

alter table public.inventory
  add constraint inventory_variant_id_fkey
  foreign key (variant_id)
  references public.product_variants(variant_id)
  on delete cascade;

alter table public.cart_items
  drop constraint if exists cart_items_product_id_fkey;

alter table public.cart_items
  add constraint cart_items_product_id_fkey
  foreign key (product_id)
  references public.products(product_id)
  on delete cascade;

alter table public.cart_items
  drop constraint if exists cart_items_variant_id_fkey;

alter table public.cart_items
  add constraint cart_items_variant_id_fkey
  foreign key (variant_id)
  references public.product_variants(variant_id)
  on delete cascade;

alter table public.wishlist_items
  drop constraint if exists wishlist_items_product_id_fkey;

alter table public.wishlist_items
  add constraint wishlist_items_product_id_fkey
  foreign key (product_id)
  references public.products(product_id)
  on delete cascade;

-- ─── 2. Ensure table-level grants on products ────────────────────────────────

grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.product_variants to authenticated;
grant select, insert, update, delete on public.inventory to authenticated;
grant select, insert, update, delete on public.brands to authenticated;
grant select, insert, update, delete on public.categories to authenticated;

-- ─── 3. Recreate RLS policies on products (idempotent) ───────────────────────

alter table public.products enable row level security;

drop policy if exists public_active_products on public.products;
create policy public_active_products on public.products for select
  using (status = 'Active' or public.has_permission('products', 'view'));

drop policy if exists products_insert on public.products;
create policy products_insert on public.products for insert to authenticated
  with check (public.has_permission('products', 'create'));

drop policy if exists products_update on public.products;
create policy products_update on public.products for update to authenticated
  using (public.has_permission('products', 'edit'))
  with check (public.has_permission('products', 'edit'));

drop policy if exists products_delete on public.products;
create policy products_delete on public.products for delete to authenticated
  using (public.has_permission('products', 'delete'));

-- ─── 4. Recreate RLS policies on product_variants ────────────────────────────

alter table public.product_variants enable row level security;

drop policy if exists public_active_variants on public.product_variants;
create policy public_active_variants on public.product_variants for select
  using (exists (
    select 1 from public.products p
    where p.product_id = product_id and (p.status = 'Active' or public.has_permission('products', 'view'))
  ));

drop policy if exists variants_insert on public.product_variants;
create policy variants_insert on public.product_variants for insert to authenticated
  with check (public.has_permission('products', 'create'));

drop policy if exists variants_update on public.product_variants;
create policy variants_update on public.product_variants for update to authenticated
  using (public.has_permission('products', 'edit'))
  with check (public.has_permission('products', 'edit'));

drop policy if exists variants_delete on public.product_variants;
create policy variants_delete on public.product_variants for delete to authenticated
  using (public.has_permission('products', 'delete'));

-- ─── 5. Verify ───────────────────────────────────────────────────────────────

select 'Products policies:' as check_type;
select policyname, cmd, qual, with_check from pg_policies where tablename = 'products';

select 'Product variants policies:' as check_type;
select policyname, cmd, qual, with_check from pg_policies where tablename = 'product_variants';

commit;
