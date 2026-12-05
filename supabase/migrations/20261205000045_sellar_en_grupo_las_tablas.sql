-- Sellar a mucha gente de una vez, por lista de celulares.
--
-- El caso que lo pide: una quiniela. Doscientos participantes, una jornada por
-- semana, y un sello a cada quien. Hacerlo de uno en uno en el escáner son
-- doscientas veces el mismo gesto, y nadie lo va a hacer.
--
-- La idea es un *lote*: un nombre ("Jornada 14"), una lista pegada, y una
-- revisión antes de sellar. Lo que se sella queda anotado renglón por renglón,
-- y por eso se puede enseñar un resumen honesto —a quién sí, a quién no y por
-- qué— y se puede deshacer completo si la lista estaba mal.
--
-- Este archivo solo pone las tablas. Nada de lo que ya existe se toca: ni una
-- columna, ni una función. El sellado en sí lo sigue haciendo
-- `registrar_visita`, la misma de siempre.

-- ---------------------------------------------------------------------------
-- 1. Quién lo tiene encendido
-- ---------------------------------------------------------------------------
--
-- Apagado para todos salvo quien esté en esta tabla. Es una tabla y no una
-- bandera dentro de `negocios.config` por una razón concreta: escribir en
-- `negocios` mueve su `actualizado_en`, y eso despierta la cartera de todos
-- sus clientes. Encender una pantalla del panel no tiene por qué mandarle una
-- notificación a nadie.

create table if not exists public.lotes_sellos_permiso (
  negocio_id   uuid primary key references public.negocios(id) on delete cascade,
  encendido_en timestamptz not null default now(),
  nota         text
);

-- ---------------------------------------------------------------------------
-- 2. Los lotes
-- ---------------------------------------------------------------------------

create table if not exists public.lotes_sellos (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  nombre       text not null check (length(btrim(nombre)) between 1 and 60),
  lada         text not null default '52' check (lada ~ '^[0-9]{1,4}$'),
  creado_en    timestamptz not null default now(),
  creado_por   text not null,
  deshecho_en  timestamptz,
  deshecho_por text
);

-- El nombre es la identidad del lote: pegar otra vez la lista de "Jornada 14"
-- cae en el mismo lote, y por el índice de abajo nadie se sella dos veces.
-- Sin distinguir mayúsculas ni espacios de más, que es como la gente escribe.
create unique index if not exists lotes_sellos_nombre
  on public.lotes_sellos (negocio_id, lower(btrim(nombre)));
create index if not exists lotes_sellos_negocio
  on public.lotes_sellos (negocio_id, creado_en desc);

-- ---------------------------------------------------------------------------
-- 3. Renglón por renglón
-- ---------------------------------------------------------------------------
--
-- Se guarda lo que la persona pegó *y* el número normalizado, porque cuando
-- algo no cuadra lo que el dueño quiere ver es su propia línea, no una versión
-- limpia que ya no reconoce.

create table if not exists public.lotes_sellos_renglones (
  id            uuid primary key default gen_random_uuid(),
  lote_id       uuid not null references public.lotes_sellos(id) on delete cascade,
  negocio_id    uuid not null references public.negocios(id) on delete cascade,
  crudo         text not null,                                    -- tal como venía
  e164          text,                                             -- dígitos con lada, sin "+"
  cliente_id    uuid references public.clientes(id) on delete set null,
  visita_id     uuid references public.visitas(id) on delete set null,
  resultado     text not null check (resultado in
                  ('sellado', 'no_encontrado', 'invalido', 'repetido', 'ya_hoy', 'ya_en_lote', 'rechazado')),
  motivo        text,
  en            timestamptz not null default now(),
  deshecho_en   timestamptz,
  sin_deshacer  text                                              -- por qué no se pudo revertir
);

-- La regla que hace que reintentar sea inofensivo: una tarjeta se sella una
-- sola vez por lote. Si se vuelve a mandar la misma tanda —porque se cortó la
-- red, porque el dueño le picó dos veces— el segundo intento rebota aquí.
create unique index if not exists lotes_sellos_una_vez
  on public.lotes_sellos_renglones (lote_id, cliente_id)
  where cliente_id is not null and resultado = 'sellado';

create index if not exists lotes_sellos_renglones_lote
  on public.lotes_sellos_renglones (lote_id, en);

-- ---------------------------------------------------------------------------
-- 4. Puertas cerradas
-- ---------------------------------------------------------------------------
--
-- Como en `entregas_tarjeta`: sin políticas, a propósito. Nadie lee ni escribe
-- estas tablas de frente. Todo entra y sale por las funciones del archivo
-- siguiente, que son las que saben quién está pidiendo y si puede.

alter table public.lotes_sellos_permiso   enable row level security;
alter table public.lotes_sellos           enable row level security;
alter table public.lotes_sellos_renglones enable row level security;

revoke all on table public.lotes_sellos_permiso   from anon, authenticated;
revoke all on table public.lotes_sellos           from anon, authenticated;
revoke all on table public.lotes_sellos_renglones from anon, authenticated;
