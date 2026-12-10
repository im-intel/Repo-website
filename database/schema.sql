create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  service_id text not null,
  service_name text not null,
  visit_price integer not null check (visit_price >= 0),
  customer_name text not null check (char_length(customer_name) between 2 and 100),
  customer_contact text not null check (char_length(customer_contact) between 5 and 120),
  consented_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'contacted', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists bookings_created_at_idx
  on public.bookings (created_at desc);

alter table public.bookings enable row level security;

revoke all on table public.bookings from anon, authenticated;
grant insert on table public.bookings to service_role;
