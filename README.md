# DA-DI Ferretería — Tienda online de materiales para la construcción

Tienda online y marketplace de **DA-DI Ferretería** (San Juan 441, Mattaldi, Córdoba): ferretería, materiales de construcción e implementos agrícolas. Los **fabricantes y distribuidores** tienen su tienda propia, los **compradores** cotizan y compran con una cuenta única, y un **panel de administración** gestiona todo.

![Next.js 15](https://img.shields.io/badge/Next.js-15-black) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue) ![Turso](https://img.shields.io/badge/DB-SQLite%20(Turso%20%2F%20libSQL)-green) ![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8)

## 🚀 Ver la demo online

### Opción A — Vercel (recomendado, gratis)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Somospopups/DaDi-Ferreteria)

> **Para que lo cargado/importado PERSISTA en producción (v24):** conectá una base **Turso** (SQLite en la nube, gratis) al proyecto de Vercel.
>
> 1. En Vercel: **Marketplace → Turso Cloud → Connect to project** (te crea la base y setea las variables `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`; si preferís a mano, cargalas en *Settings → Environment Variables*).
> 2. Redeploy (Vercel lo dispara solo al conectar la integración).
> 3. Listo: la app detecta las variables y usa Turso; en el primer arranque crea las tablas y siembra la demo.
>
> Sin esas variables la app sigue andando con un archivo SQLite local (`data/dadi.db` en tu máquina; `/tmp/dadi.db` en Vercel), pero ahí los datos son efímeros.

### Opción B — Railway / Render / Fly.io / VPS (Docker, con SQLite persistente)

El repo trae `Dockerfile` + `render.yaml`. En Railway: *New Project → Deploy from GitHub repo* → detecta el Dockerfile automáticamente. Montá un volumen en `/app/data` para conservar la base.

### Opción C — Correrlo localmente

```bash
npm install
npm run dev        # http://localhost:3000
# o
npm run build && npm start
```


La base de datos (SQLite en `data/dadi.db`) se crea y puebla sola en el primer arranque: **10 tiendas, 40 categorías, 74 productos, 16 pedidos históricos** y un presupuesto de ejemplo. Para volver al estado inicial: `npm run db:reset`.

## 👤 Cuentas de demostración

| Rol | Correo | Contraseña | Acceso |
|---|---|---|---|
| Administrador | `admin@dadiferreteria.com.ar` | `admin123` | `/login` → `/admin` |
| Vendedor (Comercial CMP) | `vendedor@dadiferreteria.com.ar` | `vendedor123` | `/login` → `/admin` |
| Vendedor (Centrosec) | `centrosec@dadiferreteria.com.ar` | `vendedor123` | `/login` → `/admin` |
| Comprador | `comprador@dadiferreteria.com.ar` | `comprador123` | `/cuenta/ingresar` |

También podés registrar compradores nuevos desde `/cuenta/registro` y crear vendedores desde **Admin → Usuarios**.

## ✨ Qué incluye

### Tienda pública (`/`)
- Home con hero, rubros, destacados, tiendas oficiales y últimos ingresos.
- **Catálogo** (`/productos`) con búsqueda, filtro por categoría (9 rubros / 31 subcategorías) y por tienda, orden y paginación.
- **Ficha de producto** (`/productos/[slug]`): stock, precio por unidad de venta, agregar al carrito, agregar a presupuesto y relacionados.
- **Tiendas oficiales** (`/tiendas`, `/tiendas/[slug]`) con branding propio por vendedor y WhatsApp.
- **Carrito** (`/carrito`) persistente en el navegador, con envío gratis desde $800.000.
- **Checkout** (`/checkout`): entrega (envío/retiro), dirección, medio de pago (Mercado Pago, transferencia, tarjeta, efectivo), notas y creación real del pedido con descuento de stock.
- **Mis compras** (`/cuenta`, `/cuenta/pedidos`, `/cuenta/pedidos/[id]`) con línea de tiempo del pedido.
- **Mis presupuestos** (`/presupuestos`, `/presupuestos/[id]`): armá presupuestos por producto, ajustá cantidades, pasalos al carrito o **solicitalos a los vendedores**.
- Página **Vendé en DA-DI** (`/vender`).

### Panel de administración (`/admin`)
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
| Estilos | Tailwind CSS v4 (paleta DA-DI: verde `#23a915`, amarillo `#fdd613`, ámbar `#a16207`, negro `#131313`, hueso `#faf7f2`) |
| Base de datos | SQLite (Turso / libSQL con `@libsql/client`) con seed automático |
| Auth | Sesión JWT (`jose`) en cookie httpOnly + contraseñas con `bcryptjs` |
| Iconos | lucide-react |

## 📁 Estructura

```
src/
├─ app/
│  ├─ (store)/          # tienda pública (layout con header/footer)
│  │  ├─ page.tsx       # home
│  │  ├─ productos/     # catálogo y ficha
│  │  │  ├─ carrito/, checkout/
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
- **Producción**: definí `AUTH_SECRET` en el entorno y conectá Turso con `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` (ver arriba).

## 🩺 Notas

- En Vercel, **sin Turso**, la base SQLite se guarda en `/tmp/dadi.db` (escritura efímera y por instancia): ideal para demo, no para producción. Con Turso conectado los datos persisten.
- El túnel temporal (`tunnel.sh`, srv.us) sirve para compartir una instancia corriendo en una máquina local/sandbox sin deploy.
EOF
