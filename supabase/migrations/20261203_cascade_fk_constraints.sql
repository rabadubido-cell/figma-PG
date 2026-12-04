-- Add ON DELETE CASCADE to foreign keys so deleting a product
-- also removes dependent rows (purchase order items, order items,
-- reviews, interactions, recommendations, cart items, wishlist items).
-- Run this AFTER pdf_rbac.sql and purchase_management.sql.

-- ─── purchase_order_items: cascade deletes ───────────────────────────────────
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

-- ─── order_items: cascade deletes ────────────────────────────────────────────
alter table public.order_items
  drop constraint if exists order_items_variant_id_fkey;

alter table public.order_items
  add constraint order_items_variant_id_fkey
  foreign key (variant_id)
  references public.product_variants(variant_id)
  on delete cascade;

-- ─── product_reviews: cascade deletes ────────────────────────────────────────
alter table public.product_reviews
  drop constraint if exists product_reviews_product_id_fkey;

alter table public.product_reviews
  add constraint product_reviews_product_id_fkey
  foreign key (product_id)
  references public.products(product_id)
  on delete cascade;

-- ─── customer_product_interactions: cascade deletes ──────────────────────────
alter table public.customer_product_interactions
  drop constraint if exists customer_product_interactions_product_id_fkey;

alter table public.customer_product_interactions
  add constraint customer_product_interactions_product_id_fkey
  foreign key (product_id)
  references public.products(product_id)
  on delete cascade;

-- ─── recommendations: cascade deletes ────────────────────────────────────────
alter table public.recommendations
  drop constraint if exists recommendations_product_id_fkey;

alter table public.recommendations
  add constraint recommendations_product_id_fkey
  foreign key (product_id)
  references public.products(product_id)
  on delete cascade;

-- ─── inventory: cascade deletes (already unique on variant_id) ───────────────
alter table public.inventory
  drop constraint if exists inventory_variant_id_fkey;

alter table public.inventory
  add constraint inventory_variant_id_fkey
  foreign key (variant_id)
  references public.product_variants(variant_id)
  on delete cascade;

-- ─── cart_items: cascade deletes ─────────────────────────────────────────────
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

-- ─── wishlist_items: cascade deletes ─────────────────────────────────────────
alter table public.wishlist_items
  drop constraint if exists wishlist_items_product_id_fkey;

alter table public.wishlist_items
  add constraint wishlist_items_product_id_fkey
  foreign key (product_id)
  references public.products(product_id)
  on delete cascade;

-- ─── inventory_movements: cascade deletes (already set null) ─────────────────
-- inventory_movements already uses ON DELETE SET NULL for order_id and
-- purchase_order_id. variant_id references product_variants with no action,
-- which is fine since movements are append-only audit history.

commit;
