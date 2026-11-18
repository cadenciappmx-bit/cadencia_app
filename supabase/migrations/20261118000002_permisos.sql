-- Permisos explícitos por tabla. Las filas las sigue limitando RLS
-- (cada quien solo ve su negocio); esto define QUÉ columnas y operaciones.

grant usage on schema public to anon, authenticated;

grant select on public.negocios, public.miembros, public.clientes, public.paquetes_cliente,
  public.visitas, public.canjes, public.opiniones, public.contactos, public.toques
  to authenticated;

-- Datos del negocio editables directo; el programa de lealtad solo vía cambiar_programa()
-- (para convertir saldos), por eso "lealtad" no está aquí.
grant update (nombre, giro, zona_horaria, config, reglas, paquetes) on public.negocios to authenticated;

-- De las opiniones solo se puede marcar "atendida".
grant update (atendida_en) on public.opiniones to authenticated;

-- Registro de contactos por WhatsApp (y corregir "no se envió").
grant insert (negocio_id, cliente_id, canal, motivo, por) on public.contactos to authenticated;
grant delete on public.contactos to authenticated;
