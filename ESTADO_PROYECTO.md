# Estado del proyecto · cadencia

Última revisión: 18 de noviembre de 2026 · commit `97d2eb1` · árbol limpio, todo subido a `main`.

## Qué estamos construyendo

Software de lealtad para negocios locales de Hermosillo. Un toque en el stand (NFC + QR) abre la
página del local: menú o servicios, Wi-Fi y tarjeta de lealtad. El personal suma visitas desde un
escáner y el dueño ve en su panel a quién atender hoy.

- **Repositorio:** `cadenciappmx-bit/cadencia_app`
- **Sitio:** https://enchanting-dusk-d09b74.netlify.app (público, se publica solo con cada push)
- **Base de datos:** Supabase, proyecto `ebrhxsqeiabfhaztbnum`
- **Documento maestro:** la fuente de las decisiones de producto (PDF, fuera del repo)

**Módulo en curso:** que un cliente pueda recuperar su tarjeta desde otro teléfono. Es el único
hueco que queda en el recorrido real: hoy la app pide un código de 6 dígitos y **nadie lo envía**.

**Lo anterior ya quedó:** la app conectada a Supabase está confirmada con datos de verdad. En la
base hay una cuenta con correo confirmado, el negocio `cenpod-quiroga` (clínica, 6 consultas por
premio), un empleado con PIN, 2 clientes inscritos desde su teléfono y 1 visita registrada. Su
página real abre bien en celular.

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
- **Verificación del cliente por código** al entrar desde otro teléfono (falta quién lo envíe).
- **La tarjeta del cliente ya no se pierde en el iPhone:** la sesión vive en una cookie que pone el
  servidor (`/api/tarjeta`, 400 días). Safari borraba localStorage tras unos días.
- **Freno de solicitudes** en `unirse` y `pedir_codigo`: por conexión y negocio (60 y 30 por hora) y
  por negocio (300 y 200 por hora) como red de seguridad.
- **Landing** con la app real dentro del iPhone de la portada y **demo de 3 teléfonos** en `/demo`.
- **Medición:** se cuentan las aperturas de la página y el panel muestra qué porcentaje se une.

## Qué sigue incompleto

| Pendiente | Nota |
| --- | --- |
| **Entregar el código de verificación** | Es lo que falta para cerrar el recorrido. Hoy `modoDemo` está apagado en el negocio real, así que quien toque "¿Ya tienes tarjeta?" se queda esperando un SMS que nadie manda. |
| Apple Wallet y Google Wallet | Apple necesita cuenta de desarrollador (US$99/año); Google es gratis pero requiere alta de emisor. |
| App de iOS con App Clip y NFC | Fase v2 del documento; no existe código todavía. |
| Deshacer canjes | Solo se pueden deshacer visitas. |
| Precios de los planes | Se definen después del piloto; la landing dice "precio en tu visita". |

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
- **Los topes del freno son holgados a propósito:** en un local todos los clientes pueden salir con
  la misma IP del Wi-Fi y nadie debe quedarse sin su tarjeta.
- **La demo debe seguir funcionando siempre**, es la herramienta de venta en persona.
- **Español de México, cálido y directo.** Sin tecnicismos en lo que ve el usuario.

## Archivos clave

- `src/lib/loyalty.ts` — motor: ganancias, canjes, conversión entre mecánicas, vencimientos.
- `src/lib/store.tsx` — modos demo / dueño / público, la sesión del cliente y todas las acciones.
- `src/app/api/tarjeta/route.ts` — la cookie donde vive esa sesión.
- `src/lib/remote.ts` — traducción entre las tablas de Supabase y las pantallas.
- `src/lib/giros.ts` — plantillas por giro.
- `src/app/alta/page.tsx` · `src/app/panel/ajustes/page.tsx` · `src/components/business/editors.tsx`
- `src/app/panel/escaner/page.tsx` · `src/components/panel/CameraScanner.tsx`
- `supabase/migrations/*.sql` (9 migraciones, todas aplicadas) · `supabase/README.md`
- `netlify.toml` — build y datos públicos de Supabase.

**Cambios locales pendientes:** ninguno. `git status` limpio y `HEAD` igual que `origin/main`.
`.env.local` existe solo en este entorno y no se sube.

## Pruebas que sí se ejecutaron

Todas pasaron; no hay errores conocidos pendientes.

- **SQL (4 archivos en `supabase/tests/`), en Postgres local y en la base real, dentro de
  transacciones que se revierten:** reglas contra trampas, canjes con cashback, vencimientos,
  aislamiento entre negocios, bloqueo del PIN y el freno de solicitudes (cubetas, de dónde sale la
  IP, y que nadie pueda leer esa tabla desde la app). No dejan datos: la base real sigue con
  1 negocio y 2 clientes.
- **Navegador (Playwright):** la sesión guardada en el navegador se sube a la cookie, la cookie dura
  400 días y en una visita nueva el token sale de ella; la demo de la portada y la de 3 teléfonos
  siguen vivas; la página real del negocio abre bien en iPhone.
- `npx tsc --noEmit`, `npm run lint` y `npm run build` sin errores.

## Siguiente paso exacto

**Decidir cómo le llega el código al cliente.** Dos caminos:

1. **Que lo lea el personal** (sin costo, se puede hacer ya): el cliente ve "pídele el código a quien
   te atiende" y el empleado lo ve en el escáner, con su PIN. Sirve para el mostrador, que es donde
   pasa casi siempre.
2. **SMS o WhatsApp** (con proveedor, cuesta por mensaje): sirve también fuera del local.

Mientras tanto, **no encender `modoDemo`** en el negocio real: muestra el código en la pantalla de
quien lo pida, así que cualquiera podría entrar a la tarjeta de otro.

**Cómo verificar que quedó bien** (cuando esté el camino elegido):

- Un cliente que ya tiene tarjeta abre la página desde otro teléfono, toca "¿Ya tienes tarjeta?" y
  llega a ver su saldo sin volver a registrarse.
- Nadie puede entrar a la tarjeta de otro solo con el número de teléfono.
- En el teléfono del cliente, cerrar y volver a abrir el navegador no pide el código de nuevo.
