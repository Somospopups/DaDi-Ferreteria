# XCONS — Marketplace de materiales para la construcción

Réplica funcional del ecosistema **XCONS** (`xcons.com.ar` + `admin.xcons.com.ar`): un marketplace multi-vendedor donde **fabricantes y distribuidores** tienen su tienda propia, los **compradores** cotizan y compran con una cuenta única, y un **panel de administración** gestiona todo.

> Demo educativa. No está afiliada a XCONS ni a Ecosistema Digital SAS.

![Next.js 15](https://img.shields.io/badge/Next.js-15-black) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue) ![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-green) ![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8)

## 🚀 Ver la demo online

### Opción A — Vercel (recomendado, gratis)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/TU-USUARIO/xcons-marketplace)

> El repo incluye `vercel.json` con un **install command custom** que compila `better-sqlite3` para el runtime de Vercel (Node 20.x), así funciona sin tocar código. La base SQLite vive en `/tmp` (el seed se regenera solo en cada instancia en frío): perfecto para una demo; para producción real, migrar a Postgres.
>
> ⚠️ En el dashboard de Vercel: **Settings → Functions → Node.js Version → 20.x** (necesario para `better-sqlite3`).

### Opción B — Railway / Render / Fly.io / VPS (Docker, con SQLite persistente)

El repo trae `Dockerfile` + `render.yaml`. En Railway: *New Project → Deploy from GitHub repo* → detecta el Dockerfile automáticamente. Montá un volumen en `/app/data` para conservar la base.

### Opción C — Correrlo localmente

```bash
npm install
npm run dev        # http://localhost:3000
# o
npm run build && npm start
```

> En Windows, si `npm install` falla en `better-sqlite3`, usá **Node 20 LTS** (o instalá *Visual Studio Build Tools*). También podés usar `npx --yes create-next-app`… no, simplemente asegurate de tener Node 20.

La base de datos (SQLite en `data/xcons.db`) se crea y puebla sola en el primer arranque: **10 tiendas, 40 categorías, 74 productos, 16 pedidos históricos** y un presupuesto de ejemplo. Para volver al estado inicial: `npm run db:reset`.

## 👤 Cuentas de demostración

| Rol | Correo | Contraseña | Acceso |
|---|---|---|---|
| Administrador | `admin@xcons.com.ar` | `admin123` | `/login` → `/admin` |
| Vendedor (Comercial CMP) | `vendedor@xcons.com.ar` | `vendedor123` | `/login` → `/admin` |
| Vendedor (Centrosec) | `centrosec@xcons.com.ar` | `vendedor123` | `/login` → `/admin` |
| Comprador | `comprador@xcons.com.ar` | `comprador123` | `/cuenta/ingresar` |

También podés registrar compradores nuevos desde `/cuenta/registro` y crear vendedores desde **Admin → Usuarios**.

## ✨ Qué incluye

### Tienda pública (`/`)
- Home con hero, rubros, destacados, tiendas oficiales y últimos ingresos.
- **Catálogo** (`/productos`) con búsqueda, filtro por categoría (9 rubros / 31 subcategorías reales de XCONS) y por tienda, orden y paginación.
- **Ficha de producto** (`/productos/[slug]`): stock, precio por unidad de venta, agregar al carrito, agregar a presupuesto y relacionados.
- **Tiendas oficiales** (`/tiendas`, `/tiendas/[slug]`) con branding propio por vendedor y WhatsApp.
- **Carrito** (`/carrito`) persistente en el navegador, con envío gratis desde $800.000.
- **Checkout** (`/checkout`): entrega (envío/retiro), dirección, medio de pago (Mercado Pago, transferencia, tarjeta, efectivo), notas y creación real del pedido con descuento de stock.
- **Mis compras** (`/cuenta`, `/cuenta/pedidos`, `/cuenta/pedidos/[id]`) con línea de tiempo del pedido.
- **Mis presupuestos** (`/presupuestos`, `/presupuestos/[id]`): armá presupuestos por producto (como en XCONS), ajustá cantidades, pasalos al carrito o **solicitalos a los vendedores**.
- Página **Vendé en XCONS** (`/vender`).

### Panel de administración (`/admin`, estilo `admin.xcons.com.ar`)
- **Dashboard**: ventas totales y del mes, pedidos, productos y compradores; gráfica de ventas por mes, top productos, pedidos recientes y alertas.
- **Productos**: búsqueda, filtros por tienda/estado/stock bajo, alta, edición, activar/pausar y baja lógica.
- **Pedidos**: tabs por estado, detalle con cliente, entrega, pago y cambio de estado con un clic.
- **Tiendas**: alta/edición (tipo, color de marca, responsable, ciudad), pausar/activar, ventas y productos por tienda.
- **Usuarios** (solo admin): compradores, vendedores y administradores; crear cuentas de vendedor.

### Roles y permisos
- **admin**: ve y gestiona todo el ecosistema.
- **vendor**: solo su(s) tienda(s) — ve únicamente pedidos con productos propios y los totales de su tienda; no puede administrar otras tiendas ni usuarios.
- **buyer**: su cuenta, sus compras y sus presupuestos.

## 🧱 Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js 15 (App Router, Server Components, Server Actions) |
| Lenguaje | TypeScript |
| Estilos | Tailwind CSS v4 (paleta basada en el sitio real: verde `#15814b` y azul `#1d4e71`) |
| Base de datos | SQLite (`better-sqlite3`) con seed automático |
| Auth | Sesión JWT (`jose`) en cookie httpOnly + contraseñas con `bcryptjs` |
| Iconos | lucide-react |

## 📁 Estructura

```
src/
├─ app/
│  ├─ (store)/          # tienda pública (layout con header/footer)
│  │  ├─ page.tsx       # home
│  │  ├─ productos/     # catálogo y ficha
│  │  ├─ tiendas/       # tiendas oficiales
│  │  ├─ carrito/, checkout/
│  │  ├─ cuenta/        # login, registro, mis compras
│  │  └─ presupuestos/  # presupuestos del comprador
│  ├─ login/            # login del panel (estilo admin)
│  ├─ admin/            # panel: dashboard, products, orders, stores, customers
│  └─ api/              # logout, quotes/[id]
├─ components/          # store/* y admin/*
└─ lib/
   ├─ db.ts, schema.ts, seed.ts     # SQLite + esquema + datos
   ├─ session.ts, auth.ts           # JWT y helpers de sesión
   ├─ queries.ts                    # consultas del catálogo/panel
   ├─ actions/                      # Server Actions (auth, orders, admin)
   ├─ format.ts                     # moneda ARS, fechas es-AR, estados
   └─ cart.ts                       # carrito en localStorage
```

## ⚙️ Personalización

- **Marca/colores**: `src/app/globals.css` (`--color-brand`, `--color-navy`).
- **Datos del seed**: `src/lib/seed.ts` (tiendas, categorías y productos).
- **Envío**: `FREE_SHIPPING_FROM` y `SHIPPING_COST` en `src/lib/format.ts`.
- **Imágenes**: `public/img/products/*.jpg` (reemplazables por fotos reales; también se puede pegar una URL en el formulario de producto).
- **Pagos**: la demo registra el pedido como `pendiente`; para cobrar de verdad hay que integrar Mercado Pago en `src/lib/actions/orders.ts` (`placeOrderAction`).
- **Producción**: definí `AUTH_SECRET` en el entorno; para serverless (Vercel) conviene migrar de SQLite a Postgres (Neon/Supabase) cambiando solo `src/lib/db.ts` y `src/lib/queries.ts`.

## 🩺 Notas

- En Vercel la base SQLite se guarda en `/tmp/xcons.db` (escritura efímera): ideal para demo, no para producción.
- El túnel temporal (`tunnel.sh`, srv.us) sirve para compartir una instancia corriendo en una máquina local/sandbox sin deploy.
EOF
