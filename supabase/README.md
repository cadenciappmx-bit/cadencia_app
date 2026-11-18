# Base de datos de cadencia (Supabase)

Proyecto: `ebrhxsqeiabfhaztbnum` (us-west-2).

## Migraciones (en orden)

| Archivo | Qué hace |
| --- | --- |
| `20261118000001_inicial.sql` | Tablas, RLS, funciones del dueño, del personal (con PIN) y públicas del cliente |
| `20261118000002_permisos.sql` | Permisos por tabla y columna (las filas las limita RLS) |
| `20261118000003_vencimientos_diarios.sql` | `pg_cron`: vence saldos todos los días 3:05 a.m. Hermosillo |
| `20261118000004_endurecer.sql` | Ajustes del asesor de seguridad |

Se aplican con `python3 supabase/aplicar.py supabase/migrations/ARCHIVO.sql`
(usa la API de administración; el token lo pone el entorno, no el script).

## Modelo de seguridad

- **Dueño y gerentes** (`miembros`, correo + contraseña de Supabase Auth): leen todo lo de su negocio vía RLS.
  Nadie ve datos de otro negocio.
- **Personal**: no tiene cuenta. Usa el dispositivo del negocio y se identifica con un **PIN de 4 dígitos**
  (guardado con bcrypt; 5 intentos fallidos lo bloquean 10 minutos). El hash del PIN nunca sale de la base.
- **Clientes**: no tocan tablas. Usan funciones públicas con un **token de sesión** (solo se guarda su hash).
- Saldos, visitas y canjes **solo cambian por funciones** que aplican las reglas contra trampas en el servidor.

## Funciones

**Públicas (cliente):** `pagina_publica`, `unirse`, `pedir_codigo`, `verificar_codigo`, `mi_tarjeta`, `salir`, `opinar`, `registrar_toque`.

**Dueño:** `crear_negocio`, `guardar_personal`, `desactivar_personal`, `cambiar_programa`, `aplicar_vencimientos`.

**Personal (requieren PIN):** `registrar_visita`, `deshacer_visita`, `canjear`, `vender_paquete`, `descontar_sesion`.

## Pendiente

- Envío real del código por SMS/WhatsApp (hoy, con `config.modoDemo = true` la función devuelve el código).
- Límite de solicitudes por IP / captcha en `unirse` y `pedir_codigo` antes de abrir al público.

## Pruebas

`supabase/tests/*.sql` corren de punta a punta dentro de una transacción que se revierte
(no dejan datos). `python3 supabase/aplicar.py supabase/tests/prueba_funciones.sql`.
