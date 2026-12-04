-- Fix: Add ON DELETE CASCADE to inventory_movements.variant_id FK
-- This allows deleting product variants (and products that cascade to them)
-- without being blocked by inventory_movements history rows.

alter table public.inventory_movements
  drop constraint if exists inventory_movements_variant_id_fkey;

alter table public.inventory_movements
  add constraint inventory_movements_variant_id_fkey
  foreign key (variant_id)
  references public.product_variants(variant_id)
  on delete cascade;

-- Verify
select 'inventory_movements FK updated' as status;

commit;
