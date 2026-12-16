# Estado del proyecto · cadencia

Última revisión: **15 de diciembre de 2026** · `git status` limpio.
`main` en `809dc2f`, publicado. Rama `claude/app-ios` en `597e90a`, **15 commits sin fusionar**.

## Qué estamos construyendo

Software de lealtad para negocios locales de México. Un toque en el stand (NFC + QR) abre la página
del local; el personal suma visitas desde un escáner con PIN y el dueño ve en su panel a quién
atender hoy. La tarjeta del cliente vive en Apple Wallet y Google Wallet — **no hay app para el
cliente, y ese es el argumento de venta**.

- **Repositorio:** `cadenciappmx-bit/cadencia_app` · **Sitio:** https://www.appcadencia.com (Vercel,
  publica con cada push a `main`) · **Base:** Supabase `ebrhxsqeiabfhaztbnum`.
- **En producción:** 15 negocios. 4 pagan $149/mes (El Buen Frappe Coffee, Ocampo Detailing,
  Pedi Medi, Xhinails); 7 siguen en $0.

**Módulo activo: la app de iOS para el dueño** (rama `claude/app-ios`). Es el panel envuelto con
Capacitor. El cliente sigue sin app, a propósito.

## Qué quedó implementado

**En `main`, ya publicado.** Todo el producto anterior, más lo de esta tanda: las dos recompensas
visibles en la tarjeta con premios en el camino; el tablero de cobros como hoja editable en el
renglón; los sellos de bienvenida configurables; el enlace público de cada negocio con botón de
copiar; el buscador del escáner que ya no abre el teclado en celular; cerrar sesión que no saca al
navegador; y la cabecera del celular reducida a un avatar con todo adentro.

**En la rama `claude/app-ios`, sin fusionar.** Proyecto de Capacitor (`capacitor.config.ts`,
`app-shell/`), ícono 1024 generado desde la geometría del logo, pantalla de sin conexión, borrado de
cuenta con 14 días de gracia, avisos push al dueño (cola en la base + ruta que los manda) y el puente
nativo `src/lib/nativo.ts`.

**La base va por delante del código.** Las migraciones 53 (`borrar_mi_cuenta`) y 54
(`avisos_al_dueno`) **ya están aplicadas en producción** aunque su pantalla viva solo en la rama. Es
seguro: nada en `main` las llama, y los avisos no salen sin la llave de APNs.

## Qué sigue incompleto

| Qué | Qué falta |
| --- | --- |
| Publicar la app | macOS 26 y Xcode 26. Xcode 16.4 no instala en un iPhone con iOS 26.6 |
| Avisos push | Una llave `.p8` de APNs en Vercel. Sin ella la cola se llena y no se manda nada |
| Cámara nativa | El puente está; no hay lector instalado. Hoy usa la del navegador, que funciona |
| Ficha de la tienda | Capturas, textos y el formulario de privacidad |
| Aviso de baja | Solo se ve en Ajustes, no en todo el panel. Es pulido, no requisito |

## Decisiones y requisitos que hay que respetar

- **Las llaves privadas nunca pasan por el chat ni por el repositorio: van directo a Vercel.**
- **La app abre el sitio en vivo**, no trae las pantallas adentro. Así un cambio de pantalla llega sin
  pasar por Apple. El costo es la regla 4.2 de Apple, que rechaza envoltorios: hay que llegar a
  revisión con lo nativo hecho.
- **Lo que toca la web no se toca por la app.** El puente `nativo.ts` no importa nada de Capacitor —
  mira el objeto que la app inyecta— así que el paquete de la web no crece. Comprobarlo con
  `grep -rl "registerPlugin" .next/static` después de cada build.
- **El borrado de cuenta tiene dos tiempos.** Se pide, el negocio se apaga; a los 14 días se borra.
  Un negocio con más de un dueño no se va. Cancelar devuelve el estado anterior, no «encendido».
- **Los sellos de bienvenida nunca llegan a la meta** y solo alcanzan a quien se inscribe después.
- **Los avisos al dueño son los dos que el panel ya marcaba** (opinión bajo su umbral, empleado sobre
  su `alertaFactor`), con un piso de cinco visitas para el segundo. No se inventaron categorías.
- La cuenta de Apple es **individual**; el nombre de la persona sale en la ficha y está aceptado.
- El identificador es `com.appcadencia.panel`, de la familia de `pass.com.appcadencia.lealtad`.

## Archivos clave

- `capacitor.config.ts` · `app-shell/` — la app. Borrarlos deja la web igual.
- `src/lib/nativo.ts` — el puente. `enNativo()`, `useNativo()`, `escanearNativo()`, `pedirAvisos()`.
- `src/components/panel/BorrarCuenta.tsx` · migración 53 · `supabase/tests/prueba_borrar_mi_cuenta.sql`
- `src/lib/avisos/apns-app.ts` · `src/app/api/cron/avisos-app/route.ts` · migración 54
- `APP_IOS.md` — la guía de la app, con los pasos de la Mac y lo revisado en el primer arranque.

**Cambios locales pendientes: ninguno.** Ambas ramas limpias y subidas.

## Pruebas que sí se ejecutaron

Contra la base real, cada una en una transacción que se revierte:

| Prueba | Resultado |
| --- | --- |
| `prueba_sellos_de_bienvenida.sql` | **11/11** |
| `prueba_borrar_mi_cuenta.sql` | **11/11** |
| `prueba_avisos_al_dueno.sql` | **11/11** |

En el navegador, con el puente simulado: el escáner en sus tres caminos (web, app, app sin lector) y
los avisos en cuatro (web, permiso sí, permiso no, sin plugin). Todos correctos.

**Primera corrida real de la app** (15 de diciembre, simulador de iPhone 16, iOS 18.3): abre, carga
el panel en vivo y se ve como debe. **Las orillas de la pantalla estaban bien** — se temía que sin
`viewportFit: "cover"` quedaran mal y no es así; no se toca el `viewport`.

**Errores pendientes: ninguno conocido.** Build, tipos y lint limpios en las dos ramas.

## El siguiente paso exacto

**Liberar disco y actualizar.** El Mac tenía 5.6 GB libres — eso fue la causa de todo lo que falló al
armar la app, no la herramienta. Hay ~32 GB tras bajar el SDK de iOS; para macOS 26 + Xcode 26 hacen
falta unos 60.

1. Liberar hasta ~60 GB (`Ajustes → General → Almacenamiento`).
2. macOS 26 (`Ajustes → General → Actualización de software`), **y después** Xcode 26 desde la App
   Store. En ese orden: la App Store da el Xcode más nuevo que el sistema aguanta.
3. Crear la llave `.p8` de APNs en la cuenta de desarrollador y ponerla en Vercel como
   `APPLE_APNS_KEY`, `APPLE_APNS_KEY_ID` y `APPLE_APP_BUNDLE_ID`.

**Cómo verificar que quedó bien:** `xcodebuild -version` dice 26.x; conectar el iPhone 17 y que
aparezca como destino válido (no «ineligible»); compilar y que la app abra en el teléfono. Para los
avisos, que `select count(*) from public.avisos_app where enviado_en is not null` deje de ser cero
después de una opinión baja de prueba.

## Abierto, del lado del negocio

- **Gaby Altamirano** está apagado desde el 9 de diciembre. Confirmar si es a propósito.
- 7 de 15 negocios siguen en **$0**.
- Dos negocios se llaman **EL BUEN FRAPPE**; el de muestra vive en el slug `nails-studio`.
- **Cenpod** permite 8 sellos por día y el de muestra 10. Parece alto para un negocio real.
- La contraseña de la cuenta de la plataforma **se escribió en un chat una vez; hay que cambiarla.**
