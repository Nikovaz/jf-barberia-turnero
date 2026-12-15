-- ============================================================================
-- JF BARBERÍA (Piñeyro) — Esquema Supabase Realtime para Turnero + Bot n8n
-- Horario: 10:00 a 19:00 hs (turnos de 1 hora: 10, 11, 12, 13, 14, 15, 16, 17, 18)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Tabla de Barberos (Bruce + 3 incorporaciones)
create table if not exists public.jf_barbers (
  id text primary key,
  name text not null,
  role text not null default 'Barbero',
  avatar_url text,
  is_titular boolean not null default false,
  status text not null default 'active' check (status in ('active', 'ready', 'inactive')),
  sort_order int not null default 1,
  created_at timestamptz not null default now()
);

insert into public.jf_barbers (id, name, role, avatar_url, is_titular, status, sort_order)
values
  ('bruce', 'Bruce', 'Master Barber · Titular', 'assets/barber-bruce.jpg', true, 'active', 1),
  ('barber-2', 'Sillón 2', 'Próximo Barbero', null, false, 'ready', 2),
  ('barber-3', 'Sillón 3', 'Próximo Barbero', null, false, 'ready', 3),
  ('barber-4', 'Sillón 4', 'Próximo Barbero', null, false, 'ready', 4)
on conflict (id) do nothing;

-- 2. Tabla de Turnos (1 hora exacta por corte, sin doble reserva)
create table if not exists public.jf_appointments (
  id uuid primary key default gen_random_uuid(),
  barber_id text not null references public.jf_barbers(id) on delete cascade,
  date date not null,
  hour smallint not null check (hour between 10 and 18),
  client_name text not null,
  client_phone text,
  service text not null default 'Corte Clásico / Fade',
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'instagram', 'facebook', 'web')),
  notes text,
  created_at timestamptz not null default now(),
  constraint jf_appointments_unique_slot unique (barber_id, date, hour)
);

create index if not exists idx_jf_appointments_date_barber
  on public.jf_appointments (date, barber_id);

-- 3. Habilitar Realtime para que la página y la TV del salón se actualicen solas
alter publication supabase_realtime add table public.jf_appointments;

-- 4. Políticas RLS básicas (ajustar si se agrega login para Panel Jonás)
alter table public.jf_barbers enable row level security;
alter table public.jf_appointments enable row level security;

create policy "Lectura pública de barberos"
  on public.jf_barbers for select using (true);

create policy "Lectura pública de turnos"
  on public.jf_appointments for select using (true);

create policy "Inserción pública de turnos web"
  on public.jf_appointments for insert with check (true);

create policy "Borrado de turnos (admin / bot)"
  on public.jf_appointments for delete using (true);
