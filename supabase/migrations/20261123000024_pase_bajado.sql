-- Cuándo se llevó el iPhone la versión nueva del pase.
--
-- Ya se sabía cuándo el aparato venía a preguntar qué cambió (`visto_en`),
-- pero no si después se bajaba el archivo. Y esa es justo la pregunta cuando
-- un cliente dice "sigue saliéndome la promo vieja": ¿no le avisamos, o le
-- avisamos y no vino?

alter table public.pases_apple add column if not exists bajado_en timestamptz;

create or replace function public.apple_bajado(p_serial text)
returns void
language sql security definer set search_path = public, extensions as $$
  update public.pases_apple set bajado_en = now() where serial = p_serial;
$$;
revoke execute on function public.apple_bajado(text) from public;
grant execute on function public.apple_bajado(text) to anon, authenticated;

-- Cómo van los pases de un negocio, en números: cuántos hay, cuándo fue la
-- última vez que un iPhone vino a preguntar y cuándo se llevó uno la versión
-- nueva. A propósito sin seriales ni nada de cada cliente: el serial lleva el
-- código de su tarjeta y esto se lee sin iniciar sesión.
create or replace function public.apple_pases_estado(p_slug text)
returns jsonb
language sql security definer set search_path = public, extensions as $$
  select jsonb_build_object(
           'cuantos', count(*),
           'preguntaron', count(*) filter (where p.visto_en is not null),
           'ultima_pregunta', max(p.visto_en),
           'se_lo_llevaron', count(*) filter (where p.bajado_en is not null),
           'ultima_bajada', max(p.bajado_en))
    from public.pases_apple p join public.negocios n on n.id = p.negocio_id
   where n.slug = p_slug;
$$;
revoke execute on function public.apple_pases_estado(text) from public;
grant execute on function public.apple_pases_estado(text) to anon, authenticated;
