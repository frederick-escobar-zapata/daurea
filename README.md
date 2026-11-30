# Daurea

Aplicación de tienda en Next.js con catálogo, pedidos, panel de administración y PostgreSQL mediante Prisma.

## Despliegue en Vercel

1. Sube este repositorio a GitHub e impórtalo desde **Vercel → Add New → Project**. Vercel detectará Next.js automáticamente. Deja el directorio raíz como `.`.
2. Crea una base de datos PostgreSQL accesible desde Vercel. No uses la base de datos local de desarrollo para producción.
3. Antes del primer despliegue, configura las variables de entorno de producción en **Project Settings → Environment Variables**:

   | Variable | Requerida | Descripción |
   | --- | --- | --- |
   | `DATABASE_URL` | Sí | URL PostgreSQL agrupada (pooled) para las consultas de la aplicación. |
   | `DATABASE_URL_UNPOOLED` | Sí | URL PostgreSQL directa, sin pooler, para las migraciones Prisma. Neon la inyecta con la integración. |
   | `ADMIN_EMAIL` | Sí | Correo para iniciar sesión como administrador. |
   | `ADMIN_PASSWORD` | Sí | Contraseña única de al menos 16 caracteres. |
   | `AUTH_SECRET` | Sí | Secreto aleatorio de al menos 32 bytes. |
   | `NEXT_PUBLIC_WHATSAPP_NUMBER` | No | Número del negocio con código de país; solo dígitos. |

   Genera `AUTH_SECRET` localmente con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. No publiques ni incluyas estos valores en Git.

4. Conecta Neon al proyecto desde el Marketplace; la integración agrega `DATABASE_URL` (pooled) y `DATABASE_URL_UNPOOLED` (directa) como variables sensibles.
5. Aplica las migraciones existentes a la base de producción antes de que la aplicación la use:

   ```sh
   npx prisma migrate deploy
   ```

   Ejecuta el comando desde un entorno seguro donde ambas variables apunten a la base de producción. No uses `prisma db push` en producción.

6. Deja el comando de build como `npm run build` (o `npx prisma generate && npm run build`) y despliega. Vercel usará `npm ci` para instalar dependencias. En cada actualización de esquema, aplica primero las migraciones pendientes y luego despliega el código.

Las variables deben configurarse para el entorno **Production** de Vercel; configura también **Preview** si quieres que las ramas de prueba se conecten a un entorno de base de datos separado.

## Desarrollo local

```sh
npm ci
npm run dev
```

Configura tus variables locales en `.env`; usa `.env.example` como referencia. Para migraciones locales, `DATABASE_URL_UNPOOLED` puede ser la misma URL que `DATABASE_URL` si tu base local no usa pooler. Luego aplica cambios con `npx prisma migrate dev`.
