-- QA-08: Philippine address reference tables for cascading checkout dropdowns.
-- Tables: Regions -> Provinces -> Cities/Municipalities -> Barangays
-- Load the dataset (e.g. from https://github.com/isaacdarcilla/philippine-addresses)
-- into these tables separately (CSV import or seed script).
-- ZIP codes live on the city/municipality row; barangays may carry their own ZIP override.
-- Run in Supabase SQL Editor (service_role).

create table if not exists public.philippine_regions (
  region_code text primary key,
  name text not null
);

create table if not exists public.philippine_provinces (
  province_code text primary key,
  region_code text not null references public.philippine_regions(region_code),
  name text not null
);

create table if not exists public.philippine_cities_municipalities (
  city_code text primary key,
  province_code text not null references public.philippine_provinces(province_code),
  name text not null,
  zip_code text not null
);

create table if not exists public.philippine_barangays (
  barangay_code text primary key,
  city_code text not null references public.philippine_cities_municipalities(city_code),
  name text not null,
  zip_code text
);

alter table public.philippine_regions enable row level security;
alter table public.philippine_provinces enable row level security;
alter table public.philippine_cities_municipalities enable row level security;
alter table public.philippine_barangays enable row level security;

create policy philippine_regions_public_select on public.philippine_regions for select to anon, authenticated using (true);
create policy philippine_provinces_public_select on public.philippine_provinces for select to anon, authenticated using (true);
create policy philippine_cities_public_select on public.philippine_cities_municipalities for select to anon, authenticated using (true);
create policy philippine_barangays_public_select on public.philippine_barangays for select to anon, authenticated using (true);

grant select on public.philippine_regions, public.philippine_provinces, public.philippine_cities_municipalities, public.philippine_barangays to anon, authenticated;

-- Verify tables exist.
select 'philippine_regions' as table_name, count(*) as row_count from public.philippine_regions
union all
select 'philippine_provinces', count(*) from public.philippine_provinces
union all
select 'philippine_cities_municipalities', count(*) from public.philippine_cities_municipalities
union all
select 'philippine_barangays', count(*) from public.philippine_barangays;
