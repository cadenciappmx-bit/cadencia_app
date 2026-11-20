-- El problema del primer admin: la tabla `plataforma_admins` vive vacía y
-- nadie puede llenarla desde la app, así que el primero hay que ponerlo a
-- mano... y hay que estar despierto en el momento justo en que se registra.
--
-- Esto lo resuelve: se deja apuntado un correo, y cuando alguien se registra
-- con él, queda como dueño de la plataforma. El apunte se borra de una vez,
-- para que no sirva dos veces.
--
-- Los correos se apuntan fuera del repositorio, con una orden suelta.

create table if not exists public.plataforma_pendientes (
  email     text primary key,
  nota      text,
  creado_en timestamptz not null default now()
);

alter table public.plataforma_pendientes enable row level security;

create or replace function public.cadencia_admin_al_registrarse()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Pase lo que pase, registrarse no se rompe: si algo falla aquí, el alta de
  -- la cuenta sigue su camino.
  begin
    if exists (select 1 from public.plataforma_pendientes p where lower(p.email) = lower(new.email)) then
      insert into public.plataforma_admins (user_id) values (new.id) on conflict do nothing;
      delete from public.plataforma_pendientes where lower(email) = lower(new.email);
    end if;
  exception when others then
    null;
  end;
  return new;
end;
$$;

drop trigger if exists cadencia_admin_nuevo on auth.users;
create trigger cadencia_admin_nuevo
  after insert on auth.users
  for each row execute function public.cadencia_admin_al_registrarse();
