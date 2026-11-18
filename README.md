# cadencia — prototipo v1 (Piloto)

Menú, Wi-Fi y tarjeta de lealtad en un toque, con un panel que le dice al dueño qué hacer.

## Correr en local

```bash
npm install
npm run dev
```

Abre http://localhost:3000

## Rutas

| Ruta | Quién | Qué es |
| --- | --- | --- |
| `/` | — | Inicio del prototipo con acceso a las 3 experiencias |
| `/l/cafe-nogal` | Cliente | Página del local (menú, Wi-Fi, unirse, opinar) |
| `/l/cafe-nogal/unirme` | Cliente | Inscripción en 3 toques |
| `/l/cafe-nogal/tarjeta` | Cliente | Tarjeta de sellos + QR para caja |
| `/l/cafe-nogal/opinar` | Cliente | 4–5★ → Google · 1–3★ → solo al negocio |
| `/panel` | Dueño | Vista Hoy |
| `/panel/clientes` | Dueño | Base de clientes, filtros, WhatsApp, CSV |
| `/panel/escaner` | Personal | Sumar sello (cámara o búsqueda) y “¿Cuánto gastó?” |
| `/panel/opiniones` | Dueño | Quejas sin atender y ajustes de reseñas |
| `/panel/analisis` | Dueño | Métricas y resumen en lenguaje simple |

## Datos

Por ahora todo vive en `localStorage` del navegador (`src/lib/store.tsx`) con datos de
demostración generados en `src/lib/seed.ts`. El modelo (`src/lib/types.ts`) está pensado
para pasar 1:1 a tablas de Supabase.

## Demo y versión real

- **Demo** (sin sesión, `/demo`, Café Nogal, Estudio Nácar): datos de prueba en el navegador.
- **Real** (dueño con sesión en `/cuenta`): datos en Supabase. El personal usa un PIN de 4 dígitos
  en el escáner; los clientes de negocios reales entran por `/l/<slug>` y su tarjeta vive en el servidor.
- La configuración pública de Supabase está en `.env.production` y en `.env.local` (local, no se sube).
- Base de datos: ver `supabase/README.md`.
