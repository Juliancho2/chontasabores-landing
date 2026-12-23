-- ===========================================================================
-- Chonta Sabores · Panel de administración (productos + pedidos)
-- Supabase → SQL Editor → New query → pega todo → Run
-- Es idempotente: puedes volver a ejecutarlo sin romper nada.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1) Productos: lo que muestra la landing (se gestionan desde /admin)
-- ---------------------------------------------------------------------------
create table if not exists public.productos (
  id         uuid primary key default gen_random_uuid(),
  title      text        not null,
  bg         text        not null default '#F04C43',  -- color del recuadro
  img        text        not null default '',         -- URL o ruta de la imagen
  alt        text        not null default '',
  descripcion text       not null default '',
  activo     boolean     not null default true,       -- false = oculto de la landing
  orden      integer     not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2) Presentaciones: formatos y precios de cada producto
--    Ojo: unit y mayor van en PESOS (enteros), igual que total_cents en
--    la tabla ordenes. No son centavos.
-- ---------------------------------------------------------------------------
create table if not exists public.presentaciones (
  id          uuid primary key default gen_random_uuid(),
  producto_id uuid    not null references public.productos (id) on delete cascade,
  size        text    not null,                       -- "500 ml · 548 gr"
  unit        integer not null check (unit > 0),      -- precio unitario en pesos
  mayor       integer check (mayor is null or mayor > 0), -- desde 6 uds (pesos)
  activo      boolean not null default true,
  orden       integer not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists idx_presentaciones_producto
  on public.presentaciones (producto_id);

-- ---------------------------------------------------------------------------
-- 3) Admins: quiénes pueden entrar al panel
--    Evita que alguien que se registre en Supabase Auth (los signups vienen
--    activados por defecto) pueda entrar a /admin.
-- ---------------------------------------------------------------------------
create table if not exists public.admins (
  email      text primary key,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4) RLS: tablas cerradas.
--    · El público solo LEE productos/presentaciones activos (rol anon).
--    · Nadie escribe desde el navegador: no hay policies de escritura.
--    · Todas las escrituras las hace el servidor con la service key,
--      que no está sujeta al RLS.
-- ---------------------------------------------------------------------------
alter table public.productos      enable row level security;
alter table public.presentaciones enable row level security;
alter table public.admins         enable row level security;

drop policy if exists "productos visibles al publico" on public.productos;
create policy "productos visibles al publico"
  on public.productos for select
  to anon
  using (activo);

drop policy if exists "presentaciones visibles al publicas" on public.presentaciones;
create policy "presentaciones visibles al publicas"
  on public.presentaciones for select
  to anon
  using (activo);

-- admins: sin policies → solo el servidor (service key) puede leerla.
-- (la tabla ordenes ya estaba creada igual: RLS activo y sin policies)

-- ---------------------------------------------------------------------------
-- 5) Bucket de imágenes de productos: lectura pública, subida desde el panel
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('productos', 'productos', true)
on conflict (id) do nothing;

drop policy if exists "imagenes de productos visibles" on storage.objects;
create policy "imagenes de productos visibles"
  on storage.objects for select
  using (bucket_id = 'productos');
-- Sin policy de INSERT: solo el servidor sube, con la service key.

-- ---------------------------------------------------------------------------
-- 6) Semilla: los 4 productos actuales de la landing
--    (si ya los editaste en el panel, esto no los toca: usa on conflict)
-- ---------------------------------------------------------------------------
insert into public.productos (id, title, bg, img, alt, descripcion, orden) values
  ('a0000000-0000-4000-8000-000000000001', 'Mermelada de chontaduro', '#F04C43',
   '/images/mermelada.png', 'Frasco de mermelada de chontaduro',
   'Mermelada artesanal con el auténtico sabor del chontaduro. Para acompañar con galletas, panes, postres y más. Sin conservantes ni estabilizantes.', 1),
  ('a0000000-0000-4000-8000-000000000002', 'Chontaduro en almíbar', '#F78745',
   '/images/almibar.png', 'Frasco de chontaduro en almíbar',
   'Un balance perfecto entre dulzura y textura. Ideal para postres o para disfrutarlo solo, similar a un chontaduro con miel.', 2),
  ('a0000000-0000-4000-8000-000000000003', 'Chontaduro en salmuera', '#F04C43',
   '/images/salmuera.png', 'Frasco de chontaduro en salmuera',
   'Ideal para disfrutar su sabor natural en diversas preparaciones. Sin conservantes ni estabilizantes, similar a comer chontaduro con sal.', 3),
  ('a0000000-0000-4000-8000-000000000004', 'Harina de chontaduro', '#3F1E6D',
   '/images/harina.png', 'Bolsa de harina de chontaduro',
   'Harina 100% natural, rica en fibra y nutrientes. Ideal para repostería, batidos y recetas saludables.', 4)
on conflict (id) do nothing;

insert into public.presentaciones (id, producto_id, size, unit, mayor, orden) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '500 ml · 548 gr', 16000, 14000, 1),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', '250 ml · 270 gr', 12000,  9500, 2),
  ('b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', '130 ml · 145 gr',  8000,  6800, 3),
  ('b0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000002', '500 ml · 282 gr', 16000, 14000, 1),
  ('b0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000002', '250 ml · 136 gr', 12000,  9500, 2),
  ('b0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000003', '500 ml · 342 gr', 16000, 14000, 1),
  ('b0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000004', '12 kilos',       432400, null, 1),
  ('b0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000004', '500 gr',          24000, 22000, 2),
  ('b0000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000004', '250 gr',          14000, 11800, 3),
  ('b0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000004', '150 gr',          10000,  8500, 4)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 7) TU CUENTA DE ADMIN — ejecuta esto DESPUÉS de crear el usuario
--    a) Supabase → Authentication → Users → "Add user"
--       (correo + contraseña, marca "Auto Confirm User")
--    b) Desactiva los signups públicos: Authentication → Sign In / Providers
--       → Email → desmarca "Allow new users to sign up"
--    c) Cambia el correo de abajo por el que usaste en (a):
-- ---------------------------------------------------------------------------
-- insert into public.admins (email) values ('tu@correo.com') on conflict do nothing;
