import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="site-footer mt-auto">
      <div className="container py-5">
        <div className="row g-4">
          <section className="site-footer-section col-12 col-md-4">
            <Link href="/" className="font-serif fs-4 fw-bold text-decoration-none text-white">
              D&apos;ÁUREA
            </Link>
            <p className="site-footer-copy mb-0 mt-2">
              Joyas y accesorios para acompañarte en cada ocasión.
            </p>
          </section>
          <section className="site-footer-section col-12 col-md-4">
            <h2 className="site-footer-heading h6 text-uppercase fw-bold">Explora</h2>
            <nav aria-label="Navegación del pie de página" className="d-flex flex-wrap gap-3">
              <Link href="/" className="site-footer-link">Inicio</Link>
              <Link href="/tienda" className="site-footer-link">Catálogo</Link>
              <Link href="/nosotros" className="site-footer-link">Nosotros</Link>
              <Link href="/carrito" className="site-footer-link">Carrito</Link>
            </nav>
          </section>
          <section className="site-footer-section col-12 col-md-4">
            <h2 className="site-footer-heading h6 text-uppercase fw-bold">Síguenos</h2>
            <div className="d-flex flex-column gap-3" aria-label="Redes sociales">
              <a
                className="site-social-item text-decoration-none"
                href="https://www.instagram.com/daureajoyasyaccesorios/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Síguenos en Instagram como @daureajoyasyaccesorios"
              >
                <span className="site-social-icon"><i className="bi bi-instagram" aria-hidden="true" /></span>
                <span>Instagram @daureajoyasyaccesorios</span>
              </a>
              <a
                className="site-social-item text-decoration-none"
                href="https://wa.me/56958609333"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Escríbenos por WhatsApp al +56 9 5860 9333"
              >
                <span className="site-social-icon"><i className="bi bi-whatsapp" aria-hidden="true" /></span>
                <span>WhatsApp +56 9 5860 9333</span>
              </a>
            </div>
          </section>
        </div>
        <div className="site-footer-bottom text-center mt-4 pt-3">
          <small>&copy; {new Date().getFullYear()} D&apos;Áurea. Todos los derechos reservados.</small>
        </div>
      </div>
    </footer>
  );
}
