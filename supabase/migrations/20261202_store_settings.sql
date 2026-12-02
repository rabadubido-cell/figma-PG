-- Store settings table for persisting system configuration
-- Run this in the Supabase SQL Editor after schema_complete.sql / pdf_rbac.sql

create table if not exists public.store_settings (
  setting_key text primary key,
  setting_value text not null,
  updated_at timestamptz not null default now()
);

alter table public.store_settings enable row level security;

-- Only authenticated users can read settings; only super_admin can write
drop policy if exists store_settings_select on public.store_settings;
create policy store_settings_select on public.store_settings for select to authenticated
  using (true);

drop policy if exists store_settings_write on public.store_settings;
create policy store_settings_write on public.store_settings for all to authenticated
  using (public.has_permission('settings', 'manage'))
  with check (public.has_permission('settings', 'manage'));

grant select on public.store_settings to authenticated;
grant insert, update, delete on public.store_settings to authenticated;

-- Seed default values
insert into public.store_settings (setting_key, setting_value) values
  ('store_name', 'P&G Beauty PH'),
  ('store_email', 'store@pgbeauty.com'),
  ('currency', 'PHP'),
  ('timezone', 'Asia/Manila'),
  ('low_stock_threshold', '20')
on conflict (setting_key) do nothing;
