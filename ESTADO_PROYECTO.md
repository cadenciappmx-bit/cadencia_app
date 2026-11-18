# Estado del proyecto · cadencia

Última revisión: 18 de noviembre de 2026 · commit `6edae95` · árbol limpio, todo subido a `main`.

## Qué estamos construyendo

Software de lealtad para negocios locales de Hermosillo. Un toque en el stand (NFC + QR) abre la
página del local: menú o servicios, Wi-Fi y tarjeta de lealtad. El personal suma visitas desde un
escáner y el dueño ve en su panel a quién atender hoy.

- **Repositorio:** `cadenciappmx-bit/cadencia_app`
- **Sitio:** https://enchanting-dusk-d09b74.netlify.app (público, se publica solo con cada push)
- **Base de datos:** Supabase, proyecto `ebrhxsqeiabfhaztbnum`
- **Documento maestro:** la fuente de las decisiones de producto (PDF, fuera del repo)

**Módulo en curso:** conectar la app a Supabase. El modo real ya funciona; falta que el dueño
confirme el recorrido completo con una cuenta de verdad.

## Qué quedó implementado

- **Dos modos en la misma app.** Demo con datos de prueba en el navegador (Café Nogal, Estudio
  Nácar) y modo real con Supabase. Las pantallas no cambian; decide `src/lib/store.tsx`.
- **Cuenta del dueño** en `/cuenta`: crear cuenta, entrar, recuperar contraseña.
- **Personal con PIN** de 4 dígitos por turno; 5 intentos fallidos bloquean 10 minutos.
- **Motor de lealtad configurable:** sellos, puntos por gasto, cashback en pesos y paquetes de
  sesiones. Se cambia de mecánica convirtiendo los saldos de los clientes.
- **Reglas contra trampas** en el servidor: visitas por día, monto mínimo y máximo, tope por visita,
  ticket único, deshacer con registro y alerta por empleado.
- **Vencimiento de saldos** por inactividad o por antigüedad de lo ganado, con aviso configurable y
  corrida diaria con `pg_cron`.
- **Alta de negocio en 15 minutos** (`/alta`) y **Ajustes** (`/panel/ajustes`) con todo editable,
  incluida la pestaña "Tu stand" con el QR, el enlace y un cartel imprimible.
- **Plantillas por giro** (11 giros) con su página, premio y mensajes.
- **Verificación del cliente por código** al entrar desde otro teléfono.
- **Landing** con la app real dentro del iPhone de la portada y **demo de 3 teléfonos** en `/demo`.
- **Medición:** se cuentan las aperturas de la página y el panel muestra qué porcentaje se une.

## Qué sigue incompleto

| Pendiente | Nota |
| --- | --- |
| Envío real del código por SMS o WhatsApp | Hoy, con `modoDemo` activo, se muestra en pantalla. **Apagarlo antes de tener clientes reales.** |
| Apple Wallet y Google Wallet | Apple necesita cuenta de desarrollador (US$99/año); Google es gratis pero requiere alta de emisor. |
| App de iOS con App Clip y NFC | Fase v2 del documento; no existe código todavía. |
| Sesión del cliente en `localStorage` | Safari en iPhone la borra tras unos días sin visitar; debe pasar a cookie del servidor. |
| Deshacer canjes | Solo se pueden deshacer visitas. |
| Límite por IP o captcha en `unirse` y `pedir_codigo` | Necesario antes de abrir al público. |
| Precios de los planes | Se definen después del piloto; la landing dice "precio en tu visita". |
| Recorrido real de punta a punta | Nadie ha creado aún una cuenta real ni un negocio en Supabase. |

## Decisiones que hay que respetar

- **La invitación a la tarjeta va antes que el botón del menú.** El menú es el pretexto para tocar
  el stand; la tarjeta es el objetivo.
- **La dirección de la página del local nunca cambia** aunque cambie el nombre o el menú, para que
  los stands impresos sigan sirviendo.
- **Opiniones:** 4 y 5 estrellas se invitan a Google; 1 a 3 llegan solo al negocio. Existe el ajuste
  "pedir reseña a todos" por el riesgo con las políticas de Google.
- **WhatsApp uno por uno**, nunca envíos masivos, para no bloquear el número del negocio.
- **Toda la aritmética y las reglas viven en el servidor** (funciones de Postgres), no en la app.
- **El personal usa PIN, no cuentas.** Cada movimiento queda a su nombre.
- **La demo debe seguir funcionando siempre**, es la herramienta de venta en persona.
- **Español de México, cálido y directo.** Sin tecnicismos en lo que ve el usuario.

## Archivos clave

- `src/lib/loyalty.ts` — motor: ganancias, canjes, conversión entre mecánicas, vencimientos.
- `src/lib/store.tsx` — modos demo / dueño / público y todas las acciones.
- `src/lib/remote.ts` — traducción entre las tablas de Supabase y las pantallas.
- `src/lib/giros.ts` — plantillas por giro.
- `src/app/alta/page.tsx` · `src/app/panel/ajustes/page.tsx` · `src/components/business/editors.tsx`
- `src/app/panel/escaner/page.tsx` · `src/components/panel/CameraScanner.tsx`
- `supabase/migrations/*.sql` (7 migraciones) · `supabase/README.md`
- `netlify.toml` — build y datos públicos de Supabase.

**Cambios locales pendientes:** ninguno. `git status` limpio y `HEAD` igual que `origin/main`.
`.env.local` existe solo en este entorno y no se sube.

## Pruebas que sí se ejecutaron

Todas pasaron; no hay errores conocidos pendientes.

- **SQL (3 archivos en `supabase/tests/`), dentro de transacciones que se revierten:** reglas contra
  trampas, canjes con cashback, vencimientos, aislamiento entre negocios y bloqueo del PIN tras 5
  intentos. Se confirmó que no dejan datos.
- **Navegador (Playwright):** demo de 3 teléfonos sincronizada en vivo; alta de negocio completa;
  aritmética de puntos y cashback ($200 a 3 puntos por $20 = 30 puntos; 7.5% de $300 = $22.50);
  listas de vencimiento; landing en computadora y celular sin scroll horizontal; cámara leyendo un
  QR real con video simulado, tanto con el lector del navegador como con jsQR.
- **Revisión de seguridad de Supabase:** se corrigieron los dos hallazgos reales; el resto son
  funciones que revisan permisos por dentro, por diseño.
- `npx tsc --noEmit`, `npm run lint` y `npm run build` sin errores.

## Siguiente paso exacto

Lo hace el dueño, en una **pestaña nueva** (una vieja puede traer marca de demo):

1. Entrar a https://enchanting-dusk-d09b74.netlify.app/cuenta y crear la cuenta.
2. Abrir el correo de confirmación de Supabase y tocar el enlace. Si no llega, revisar spam: el
   correo de prueba de Supabase solo permite 2 envíos por hora.
3. Entrar y dar de alta un negocio de prueba.
4. En **Ajustes → Personal**, agregar un empleado con PIN.
5. En **Ajustes → Reglas**, activar el modo prueba del código si se quiere probar "¿Ya tienes
   tarjeta?" sin servicio de SMS.

**Cómo verificar que quedó bien:**

- El panel muestra el nombre del negocio nuevo, no Café Nogal, y no aparece el aviso amarillo de demo.
- En el escáner, el empleado entra con su PIN y al sumar una visita el saldo del cliente cambia.
- La página del local abre en `/l/<slug>` y el cliente puede unirse desde otro teléfono.
- En Supabase, `select count(*) from public.clientes` devuelve más de 0.

Si algo falla, lo que más ayuda es decir en qué paso y qué apareció en pantalla.
