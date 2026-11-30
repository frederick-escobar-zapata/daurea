# Daurea

Aplicación de tienda en Next.js con catálogo, pedidos, panel de administración y PostgreSQL mediante Prisma.

## Despliegue en Vercel

1. Sube este repositorio a GitHub e impórtalo desde **Vercel → Add New → Project**. Vercel detectará Next.js automáticamente. Deja el directorio raíz como `.`.
2. Crea una base de datos PostgreSQL accesible desde Vercel. No uses la base de datos local de desarrollo para producción.
3. Configura en **Project Settings → Environment Variables** las variables de aplicación para Production:

   | Variable | Requerida | Descripción |
   | --- | --- | --- |
   | `DATABASE_URL` | Sí | URL PostgreSQL agrupada (pooled) para las consultas de la aplicación. |
   | `DATABASE_URL_UNPOOLED` | Sí | URL PostgreSQL directa, sin pooler, para las migraciones Prisma. Neon la inyecta con la integración. |
   | `ADMIN_EMAIL` | Sí | Correo para iniciar sesión como administrador. |
   | `ADMIN_PASSWORD` | Sí | Contraseña única de al menos 16 caracteres. |
   | `AUTH_SECRET` | Sí | Secreto aleatorio de al menos 32 bytes. |
   | `NEXT_PUBLIC_WHATSAPP_NUMBER` | No | Número del negocio con código de país; solo dígitos. |

   Genera `AUTH_SECRET` localmente con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. No publiques ni incluyas estos valores en Git.

4. Conecta Neon al proyecto desde el Marketplace; la integración agrega `DATABASE_URL` (pooled) y `DATABASE_URL_UNPOOLED` (directa) como variables sensibles. Activa Preview Branching para que cada Preview tenga su propia rama de base de datos.
5. Configura el comando de build de Vercel como `npx prisma migrate deploy && npm run build`. Así las migraciones versionadas se aplican a la rama de base de datos del entorno antes de compilar; `npm run build` genera el cliente de Prisma antes de compilar Next.js. No uses `prisma db push` en producción.
6. Despliega. Vercel usará `npm ci` para instalar dependencias. Mantén las credenciales de administrador solo en Production; configura `NEXT_PUBLIC_WHATSAPP_NUMBER` también en Preview si necesitas que aparezca allí.

## Desarrollo local

```sh
npm ci
npm run dev
```

Configura tus variables locales en `.env`; usa `.env.example` como referencia. Para migraciones locales, `DATABASE_URL_UNPOOLED` puede ser la misma URL que `DATABASE_URL` si tu base local no usa pooler. Luego aplica cambios con `npx prisma migrate dev`.
