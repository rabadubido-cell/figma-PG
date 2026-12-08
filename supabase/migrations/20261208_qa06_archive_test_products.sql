-- QA-06: Archive test/dummy records from the storefront catalog.
-- Archives (status = 'Archived') rather than hard-deletes, preserving any
-- order history. RLS hides Archived products from the public storefront
-- (policy: status = 'Active' or public.is_admin()), and the brand filter
-- derives from visible products, so 'awvdwgbhj' / 'TestBrand' disappear too.
update public.products
set status = 'Archived'
where name in ('Oil ni Alexis', 'test', 'Test 2', 'Thsi adacdawv')
  and status <> 'Archived';

-- Verify: no test/dummy records remain Active.
select product_id, name, status from public.products
where name in ('Oil ni Alexis', 'test', 'Test 2', 'Thsi adacdawv')
order by name;
