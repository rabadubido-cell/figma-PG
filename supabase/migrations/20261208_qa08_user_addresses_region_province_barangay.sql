-- QA-08: Add region, province, barangay columns to user_addresses
-- Supports saved address selection at checkout (matches checkout shipping form)
-- Run in Supabase SQL Editor (service_role).

alter table public.user_addresses add column if not exists region text;
alter table public.user_addresses add column if not exists province text;
alter table public.user_addresses add column if not exists barangay text;

-- Verify new columns exist
select column_name, data_type, is_nullable 
from information_schema.columns 
where table_schema = 'public' and table_name = 'user_addresses'
order by ordinal_position;
