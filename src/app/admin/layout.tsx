import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getAdminSessionCookieName, verifyAdminSessionToken } from '@/lib/admin-auth';

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const session = cookieStore.get(getAdminSessionCookieName())?.value;

  if (!verifyAdminSessionToken(session)) {
    redirect('/login?next=%2Fadmin%2Fproductos');
  }

  return (
    <>
      <nav className="admin-section-nav" aria-label="Secciones de administración">
        <div className="container d-flex flex-wrap gap-2">
          <Link href="/admin/productos"><i className="bi bi-box-seam me-2" aria-hidden="true"></i>Inventario</Link>
          <Link href="/admin/pedidos"><i className="bi bi-receipt me-2" aria-hidden="true"></i>Pedidos</Link>
          <Link href="/admin/movimientos"><i className="bi bi-arrow-left-right me-2" aria-hidden="true"></i>Movimientos</Link>
          <Link href="/admin/catalogo"><i className="bi bi-tags me-2" aria-hidden="true"></i>Categorías y materiales</Link>
        </div>
      </nav>
      {children}
    </>
  );
}
