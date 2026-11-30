// src/app/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  type CategoryOption,
  getProductAvailabilityLabel,
  getProductGenderLabel,
  type Product,
} from '@/lib/product-types';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';

const PRODUCTS_PER_PAGE = 10;

interface PaginatedProducts {
  products: Product[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

function getVisiblePages(currentPage: number, totalPages: number): number[] {
  if (totalPages === 0) return [];
  const firstPage = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const lastPage = Math.min(totalPages, firstPage + 4);
  return Array.from({ length: lastPage - firstPage + 1 }, (_, index) => firstPage + index);
}

export default function HomePage() {
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const { cart, addToCart } = useCart();
  const { showToast } = useToast();

  const handleAddToCart = (product: Product) => {
    const quantityInCart = cart.find((item) => item.id === product.id)?.quantity ?? 0;
    if (product.stock <= quantityInCart) {
      showToast(`Ya agregaste todas las unidades disponibles de "${product.name}".`);
      return;
    }

    addToCart({
      id: product.id,
      name: product.name,
      price: product.price,
      material: product.material?.name || "Joyería D'Áurea",
      imageUrl: product.images?.[0] || '',
      gender: product.gender,
    });
    showToast(`"${product.name}" se agregó al carrito.`);
  };

  useEffect(() => {
    let active = true;

    async function loadCategories() {
      try {
        const response = await fetch('/api/categories');
        if (!response.ok) throw new Error('No se pudieron cargar las categorías.');
        const data: CategoryOption[] = await response.json();
        if (active) setCategories(data);
      } catch (error) {
        console.error('Error al cargar las categorías:', error);
        if (active) setCategoriesError('No se pudieron cargar las categorías.');
      }
    }

    void loadCategories();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadNewProducts() {
      try {
        setLoading(true);
        setLoadError(null);
        const response = await fetch(`/api/products?page=${page}&limit=${PRODUCTS_PER_PAGE}`);
        if (!response.ok) throw new Error('No se pudieron cargar las novedades.');
        const result: PaginatedProducts = await response.json();
        if (active) {
          setProducts(result.products);
          setTotal(result.total);
          setTotalPages(result.totalPages);
        }
      } catch (error) {
        console.error('Error al cargar las novedades:', error);
        if (active) setLoadError('No se pudieron cargar las novedades. Intenta nuevamente más tarde.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadNewProducts();
    return () => {
      active = false;
    };
  }, [page]);

  const visiblePages = getVisiblePages(page, totalPages);

  return (
    <div>
      <section className="container-fluid p-0 bg-light text-center">
        <div className="home-hero-image-wrap w-100 overflow-hidden">
          <img
            src="/hero-banner.png" 
            alt="D'Áurea Joyas & Accesorios - Colección Exclusiva" 
            className="home-hero-image w-100 h-auto object-fit-cover shadow-sm"
          />
        </div>
      </section>

      <section className="home-categories container py-4" aria-label="Explorar productos por categoría">
        {categoriesError ? (
          <p className="text-center text-muted small mb-0" role="alert">{categoriesError}</p>
        ) : categories.length > 0 ? (
          <div className="d-flex flex-column flex-sm-row align-items-center justify-content-center gap-3">
            <h2 id="home-categories-title" className="home-categories-title text-uppercase fw-semibold mb-0">
              Explorar
            </h2>
            <nav aria-label="Categorías de productos" className="d-flex flex-wrap justify-content-center gap-2">
              {categories.map((category) => (
                <Link
                  key={category.id}
                  href={`/tienda?categoria=${encodeURIComponent(category.slug)}`}
                  className="home-category-link"
                >
                  {category.name}
                </Link>
              ))}
            </nav>
          </div>
        ) : null}
      </section>

      <section className="container py-5 mt-4">
        <div className="text-center mb-5">
          <h1 className="font-serif fw-bold text-daurea-espresso mb-2">Novedades</h1>
          <p className="text-muted">Descubre los productos que llegaron recientemente a nuestra tienda.</p>
        </div>

        <div className="row g-4">
          {loading ? (
            <p className="text-center text-muted" role="status">Cargando novedades...</p>
          ) : loadError ? (
            <p className="text-center text-danger">{loadError}</p>
          ) : products.length === 0 ? (
            <p className="text-center text-muted">Pronto encontrarás nuevos productos.</p>
          ) : products.map((prod) => {
            const quantityInCart = cart.find((item) => item.id === prod.id)?.quantity ?? 0;
            const canAddToCart = prod.stock > quantityInCart;

            return (
              <div key={prod.id} className="col-12 col-md-4">
                <div className="card border-0 shadow-sm rounded-4 overflow-hidden h-100 bg-white">
                  <div className="featured-product-image-wrap">
                    <img
                      src={prod.images[0]}
                      alt={prod.name}
                      className="featured-product-image w-100 object-fit-cover"
                    />
                  </div>
                  <div className="card-body p-4 d-flex flex-column justify-content-between">
                    <div>
                      <span className="small text-uppercase text-muted d-block mb-1">
                        {prod.material.name} • {getProductGenderLabel(prod.gender)}
                      </span>
                      <h5 className="font-serif fw-bold text-daurea-espresso mb-2">{prod.name}</h5>
                      <p className="text-daurea-gold fw-bold fs-5 mb-3">${prod.price.toLocaleString('es-CL')}</p>
                      <p className={`product-stock-status${prod.stock > 0 ? ' is-available' : ' is-empty'}`}>
                        <i className={`bi ${prod.stock > 0 ? 'bi-check-circle' : 'bi-x-circle'}`} aria-hidden="true" />
                        {getProductAvailabilityLabel(prod.stock)}
                      </p>
                    </div>
                    <div className="d-grid gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddToCart(prod)}
                        disabled={!canAddToCart}
                        className="btn btn-daurea-gold featured-product-button w-100 py-2 fw-semibold text-uppercase"
                      >
                        <i className="bi bi-bag-plus me-2" aria-hidden="true" />
                        {prod.stock <= 0 ? 'Agotado' : canAddToCart ? 'Agregar al carrito' : 'Límite en carrito'}
                      </button>
                      <Link
                        href={`/producto/${prod.id}`}
                        className="btn btn-outline-dark w-100 py-2 fw-semibold text-uppercase text-decoration-none text-center"
                      >
                        Ver Detalle
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {!loading && !loadError && total > 0 && (
          <div className="d-flex flex-column flex-sm-row align-items-center justify-content-between gap-3 mt-5">
            <p className="text-muted small mb-0" aria-live="polite">
              Mostrando {(page - 1) * PRODUCTS_PER_PAGE + 1}–
              {Math.min(page * PRODUCTS_PER_PAGE, total)} de {total} productos
            </p>
            {totalPages > 1 && (
              <nav aria-label="Paginación de novedades">
                <ul className="pagination home-pagination mb-0">
                  <li className={`page-item${page === 1 ? ' disabled' : ''}`}>
                    <button
                      type="button"
                      className="page-link"
                      onClick={() => setPage((currentPage) => currentPage - 1)}
                      disabled={page === 1}
                      aria-label="Página anterior"
                    >
                      Anterior
                    </button>
                  </li>
                  {visiblePages.map((pageNumber) => (
                    <li key={pageNumber} className={`page-item${pageNumber === page ? ' active' : ''}`}>
                      <button
                        type="button"
                        className="page-link"
                        onClick={() => setPage(pageNumber)}
                        aria-current={pageNumber === page ? 'page' : undefined}
                        aria-label={`Página ${pageNumber}`}
                      >
                        {pageNumber}
                      </button>
                    </li>
                  ))}
                  <li className={`page-item${page === totalPages ? ' disabled' : ''}`}>
                    <button
                      type="button"
                      className="page-link"
                      onClick={() => setPage((currentPage) => currentPage + 1)}
                      disabled={page === totalPages}
                      aria-label="Página siguiente"
                    >
                      Siguiente
                    </button>
                  </li>
                </ul>
              </nav>
            )}
          </div>
        )}
      </section>
    </div>
  );
}