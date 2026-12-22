-- Navigo database schema (Neon / PostgreSQL 15+). Safe to run repeatedly.
-- Ids are TEXT so rows migrated from Supabase (uuid) and the old local cache both fit.

create table if not exists users (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  email text not null,
  phone text,
  password text not null,
  reset_token text,
  reset_token_expiry timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists users_email_key on users (lower(email));

create table if not exists flights (
  id text primary key default gen_random_uuid()::text,
  airline text not null,
  flight_number text,
  origin text not null,
  destination text not null,
  departure_time time not null,
  arrival_time time not null,
  duration text,
  aircraft text not null default 'Airbus A320neo',
  base_price numeric(12,2) not null check (base_price > 0),
  stops int not null default 0,
  stop_airport text,
  rating numeric(3,1) default 4.6,
  rating_count int default 0,
  on_time_pct int default 90,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists flights_route_idx on flights (origin, destination) where active;

-- seats_* hold the CAPACITY of each cabin. Availability is always derived from
-- booking_seats + seat_blocks (see seats_taken), so it can never drift.
create table if not exists flight_instances (
  id text primary key default gen_random_uuid()::text,
  flight_id text not null references flights(id) on delete cascade,
  travel_date date not null,
  gate text,
  status text not null default 'SCHEDULED',
  seats_economy int not null default 144 check (seats_economy >= 0),
  seats_premium_economy int not null default 18 check (seats_premium_economy >= 0),
  seats_business int not null default 12 check (seats_business >= 0),
  seats_first int not null default 6 check (seats_first >= 0),
  tax_amount numeric(12,2) not null default 0,
  fee_amount numeric(12,2) not null default 450,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (flight_id, travel_date)
);
create index if not exists flight_instances_date_idx on flight_instances (travel_date);

create table if not exists bookings (
  id text primary key default gen_random_uuid()::text,
  user_id text references users(id) on delete set null,
  pnr text unique,
  depart_flight_instance_id text references flight_instances(id),
  return_flight_instance_id text references flight_instances(id),
  passenger_count int not null default 1,
  base_fare numeric(12,2) default 0,
  taxes_and_fees numeric(12,2) default 0,
  seat_selection_price numeric(12,2) default 0,
  meals_price numeric(12,2) default 0,
  total_price numeric(12,2) default 0,
  paid_amount numeric(12,2),
  payment_method text,
  paid_at timestamptz,
  status text not null default 'draft',
  hold_expires_at timestamptz,
  contact_email text,
  contact_mobile text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookings_user_idx on bookings (user_id, created_at desc);
create index if not exists bookings_depart_idx on bookings (depart_flight_instance_id);

create table if not exists booking_passengers (
  id text primary key default gen_random_uuid()::text,
  booking_id text not null references bookings(id) on delete cascade,
  passenger_index int not null default 0,
  passenger_type text not null default 'adult',
  age int,
  title text,
  first_name text not null,
  middle_name text,
  last_name text not null,
  date_of_birth date,
  gender text,
  nationality text,
  frequent_flyer text,
  email text,
  country_code text,
  mobile text,
  is_primary_contact boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists booking_passengers_booking_idx on booking_passengers (booking_id);

create table if not exists booking_seats (
  id text primary key default gen_random_uuid()::text,
  booking_id text not null references bookings(id) on delete cascade,
  passenger_id text references booking_passengers(id) on delete cascade,
  flight_instance_id text not null references flight_instances(id),
  seat_number text not null,
  cabin_class text not null default 'economy',
  price numeric(12,2) default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (flight_instance_id, seat_number)
);
create index if not exists booking_seats_booking_idx on booking_seats (booking_id);

create table if not exists seat_blocks (
  flight_instance_id text not null references flight_instances(id) on delete cascade,
  seat_number text not null,
  blocked_by text,
  reason text,
  created_at timestamptz not null default now(),
  primary key (flight_instance_id, seat_number)
);

create table if not exists saved_passengers (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references users(id) on delete cascade,
  title text,
  first_name text not null,
  middle_name text,
  last_name text not null,
  date_of_birth date,
  gender text,
  nationality text,
  frequent_flyer text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists saved_passengers_key
  on saved_passengers (user_id, first_name, last_name, date_of_birth) nulls not distinct;

-- Face descriptors are AES-256-GCM encrypted by the app. Camera images are never stored.
create table if not exists user_biometric_profiles (
  id text primary key default gen_random_uuid()::text,
  user_id text not null unique references users(id) on delete cascade,
  biometric_profile_id text not null,
  face_descriptor_enc text not null,
  consent_given boolean not null default true,
  consent_timestamp timestamptz not null default now(),
  is_active boolean not null default true,
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists smart_checkins (
  id text primary key default gen_random_uuid()::text,
  booking_id text not null references bookings(id) on delete cascade,
  passenger_id text not null references booking_passengers(id) on delete cascade,
  flight_instance_id text not null references flight_instances(id),
  user_id text references users(id) on delete set null,
  method text not null default 'digiyatra',          -- digiyatra | desk
  face_descriptor_enc text,
  token_hash text,
  status text not null default 'registered',         -- registered | boarded | cancelled
  match_distance numeric(6,4),
  gate text,
  issued_at timestamptz not null default now(),
  expires_at timestamptz,
  boarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (passenger_id, flight_instance_id)
);
create index if not exists smart_checkins_instance_idx on smart_checkins (flight_instance_id);

create table if not exists gate_events (
  id bigint generated always as identity primary key,
  flight_instance_id text references flight_instances(id) on delete cascade,
  passenger_name text,
  pnr text,
  gate text,
  result text not null,                              -- ALLOWED | DENIED
  code text not null,
  match_distance numeric(6,4),
  created_at timestamptz not null default now()
);
create index if not exists gate_events_created_idx on gate_events (created_at desc);

create table if not exists addons (
  id text primary key,
  name text not null,
  category text not null,
  price numeric(12,2) not null check (price >= 0),
  active boolean not null default true,
  description text,
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists booking_addons (
  id bigint generated always as identity primary key,
  booking_id text not null references bookings(id) on delete cascade,
  addon_id text not null,
  title text not null,
  variant text,
  price numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists booking_addons_booking_idx on booking_addons (booking_id);

create table if not exists admin_audit_logs (
  id bigint generated always as identity primary key,
  admin_id text not null,
  admin_name text not null,
  role text not null,
  action text not null,
  target text not null,
  details jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_logs_created_idx on admin_audit_logs (created_at desc);

create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Every seat that is genuinely unavailable: sold, on an unexpired 15-minute hold, or blocked by staff.
create or replace view seats_taken as
  select bs.flight_instance_id, bs.seat_number, bs.cabin_class, bs.booking_id, 'booking'::text as source
  from booking_seats bs
  join bookings b on b.id = bs.booking_id
  where b.status not in ('cancelled', 'refunded')
    and (b.status <> 'draft' or b.hold_expires_at > now())
  union all
  select sb.flight_instance_id, sb.seat_number, null, null, 'block'
  from seat_blocks sb
  where not exists (
    select 1 from booking_seats bs join bookings b on b.id = bs.booking_id
    where bs.flight_instance_id = sb.flight_instance_id and bs.seat_number = sb.seat_number
      and b.status not in ('cancelled', 'refunded')
      and (b.status <> 'draft' or b.hold_expires_at > now())
  );

insert into addons (id, name, category, price, description, sort_order) values
  ('addon-bag-15', 'Extra Baggage (+15kg Check-in)', 'Baggage', 1850, 'Additional 15kg checked luggage allowance', 1),
  ('addon-meal-exec', 'Gourmet Chef''s Meal & Beverage', 'Catering', 650, 'Curated hot meal and refreshment', 2),
  ('addon-lounge-del', 'Navigo Executive Lounge Access (T3)', 'Hospitality', 1450, 'Buffet, high-speed Wi-Fi and quiet pods', 3),
  ('addon-priority-board', 'Priority Boarding & Express Security', 'Airport Services', 499, 'Fast-track security lane and priority boarding', 4),
  ('addon-wifi-high', 'High-Speed In-Flight Wi-Fi', 'Connectivity', 799, 'Stream, browse and message at 35,000 feet', 5),
  ('addon-insurance', 'Travel & Delay Insurance', 'Protection', 399, 'Cover for delays, lost luggage and medical emergencies', 6)
on conflict (id) do nothing;

-- Added December 2026. lib/migrate.ts applies the same statements when the server starts.
alter table users add column if not exists nav_points integer not null default 650 check (nav_points >= 0);
alter table users add column if not exists deleted_at timestamptz;
alter table bookings add column if not exists points_redeemed integer not null default 0;
alter table bookings add column if not exists points_earned integer not null default 0;
alter table bookings add column if not exists cancelled_at timestamptz;
alter table bookings add column if not exists cancellation_fee numeric(12,2);
alter table bookings add column if not exists refund_amount numeric(12,2);
create table if not exists rate_limits (key text primary key, count integer not null, reset_at timestamptz not null);
create table if not exists fare_history (
  route text not null, travel_date date not null, observed_on date not null, price numeric(12,2) not null,
  primary key (route, travel_date, observed_on));
