# Subir el proyecto a GitHub y publicarlo

El repo ya está commiteado (rama `master`, 100 archivos, sin `node_modules` ni base de datos).
Tenés dos caminos según lo que quieras:

---

## Camino 1 — Solo código en GitHub (tus compañeros lo clonan)

Ideal para revisar código / trabajar en equipo. La app **no se ve** en github.com, se ve
cuando cada uno la corre en su máquina. Igual de simple:

1. Creá un repo vacío en GitHub → https://github.com/new (nombre ej.: `DaDi-Ferreteria`, sin README ni licencia).
2. En el sandbox / tu terminal (dentro de la carpeta del proyecto):

```bash
git remote add origin https://github.com/Somospopups/DaDi-Ferreteria.git
git branch -M main
git push -u origin main
```

3. Tus compañeros lo bajan y corren:

```bash
git clone https://github.com/Somospopups/DaDi-Ferreteria.git
cd DaDi-Ferreteria
npm install
npm run dev          # http://localhost:3000
```

> Si no tenés el sandbox a mano: en el workspace está **`DaDi-Ferreteria.bundle`** (con todo
> el historial). Se restaura con `git clone DaDi-Ferreteria.bundle DaDi-Ferreteria`.

**Importante (privacidad):** si no querés que el código sea público, GitHub → Settings →
Danger Zone → **Change visibility → Private** y agregás a tus compañeros como colaboradores.

---

## Camino 2 — GitHub + Vercel: URL pública permanente (lo que buscás)

Cualquiera entra por internet con un link fijo, sin túneles.

1. Subí el repo como en el Camino 1.
2. Entrá a https://vercel.com/new → **Import Git Repository** → elegí tu repo.
3. Antes de Deploy, abrí **Settings → Functions → Node.js Version → 20.x** (el proyecto lo pide por `better-sqlite3`).
4. **Deploy**. En ~2 minutos tenés algo como `https://dadi-ferreteria.vercel.app`.
5. En **Settings → Environment Variables** agregá `AUTH_SECRET` con cualquier frase larga (firma de sesiones).
6. Listo: compartí el link. La base de datos demo se crea sola con el seed en cada arranque en frío
   (vive en `/tmp` del serverless: perfecto para demo; para producción real hay que pasar a Postgres).

El repo ya trae `vercel.json` (install/build command) así que no hay nada más que configurar.
Recomendación: en Vercel → Settings → Git, **Production Branch = main**.

### Alternativa: Railway / Render (SQLite persistente, Docker)

- **Railway**: https://railway.app/new → *Deploy from GitHub repo* → detecta el `Dockerfile` solo.
  Agregá un volumen montado en `/app/data` y la variable `AUTH_SECRET`.
- **Render**: https://dashboard.render.com → *New → Blueprint* → elegí el repo
  (usa `render.yaml` incluido).
- **Fly.io / VPS**: `docker build -t dadi . && docker run -p 3000:3000 -v dadi-data:/app/data dadi`

---

## Mientras tanto: el túnel temporal

`bash tunnel.sh` levanta un túnel srv.us → localhost:3000 con autoreconexión y la URL
`https://4lfakrnck7hk2pws4klkxwksai.srv.us` (estable mientras la clave SSH `~/.ssh/id_ed25519`
sea la misma). Es demo pública: no cargues datos sensibles. Si el sandbox se apaga, se corta.

---

## Cuentas demo (cualquiera de los caminos)

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@dadiferreteria.com.ar | admin123 |
| Vendedor | vendedor@dadiferreteria.com.ar | vendedor123 |
| Comprador | comprador@dadiferreteria.com.ar | comprador123 |

Panel: `/login` · Tienda: `/`
