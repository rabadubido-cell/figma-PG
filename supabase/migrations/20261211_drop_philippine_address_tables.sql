-- Philippine geography now lives in src/domain/philippines-geography.json.
-- Drop the reference tables no longer used by the app.
drop table if exists public.philippine_barangays cascade;
drop table if exists public.philippine_cities_municipalities cascade;
drop table if exists public.philippine_provinces cascade;
drop table if exists public.philippine_regions cascade;
