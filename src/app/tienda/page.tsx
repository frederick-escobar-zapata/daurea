// src/app/tienda/page.tsx
'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useWishlist, type WishlistItem } from '@/context/WishlistContext';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import {
  getProductAvailabilityLabel,
  getProductGenderLabel,
  PRODUCT_GENDERS,
  type CategoryOption,
  type Product,
  type ProductGender,
} from '@/lib/product-types';

export default function TiendaPage() {
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedGender, setSelectedGender] = useState<ProductGender | null>(null);
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const { toggleWishlist, isInWishlist } = useWishlist();
  const { cart, addToCart } = useCart();
  const { showToast } = useToast();
  const router = useRouter();

  useEffect(() => {
    let isMounted = true;

    const fetchTiendaData = async () => {
      try {
        setLoading(true);
        const [resCat, resProd] = await Promise.all([
          fetch('/api/categories'),
          fetch('/api/products')
        ]);

        if (!resCat.ok || !resProd.ok) {
          throw new Error('No se pudo cargar el catálogo.');
        }

        const dataCat: CategoryOption[] = await resCat.json();
        const dataProd: Product[] = await resProd.json();

        if (isMounted) {
          const categorySlug = new URLSearchParams(window.location.search).get('categoria');
          const initialCategory = dataCat.find((category) => category.slug === categorySlug);
          setCategories(dataCat);
          setProducts(dataProd);
          setSelectedCategory(initialCategory?.id ?? null);
        }
      } catch (error) {
        console.error("Error al conectar con la tienda de D'ÁUREA:", error);
        if (isMounted) setLoadError('No se pudo cargar el catálogo. Intenta nuevamente más tarde.');
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchTiendaData();

    return () => {
      isMounted = false;
    };
  }, []);

  const materials = Array.from(
    new Map(products.map((product) => [product.material.id, product.material])).values()
  ).sort((first, second) => first.name.localeCompare(second.name, 'es'));
  const minPriceValue = minPrice !== '' && Number.isFinite(Number(minPrice)) ? Number(minPrice) : null;
  const maxPriceValue = maxPrice !== '' && Number.isFinite(Number(maxPrice)) ? Number(maxPrice) : null;
  const invalidPriceRange = minPriceValue !== null && maxPriceValue !== null && minPriceValue > maxPriceValue;

  const filteredProducts = products.filter((product) => {
    const matchesCategory = !selectedCategory || product.category?.id === selectedCategory;
    const matchesGender = !selectedGender || product.gender === selectedGender;
    const matchesMaterial = !selectedMaterial || product.material?.id === selectedMaterial;
    const matchesMinPrice = minPriceValue === null || product.price >= minPriceValue;
    const matchesMaxPrice = maxPriceValue === null || product.price <= maxPriceValue;
    const matchesAvailability = !onlyAvailable || product.stock > 0;
    return matchesCategory
      && matchesGender
      && matchesMaterial
      && matchesMinPrice
      && matchesMaxPrice
      && matchesAvailability;
  });

  const activeFilterCount = [
    selectedCategory !== null,
    selectedGender !== null,
    selectedMaterial !== '',
    minPrice !== '',
    maxPrice !== '',
    onlyAvailable,
  ].filter(Boolean).length;

  const handleCategoryChange = (category: CategoryOption | null) => {
    setSelectedCategory(category?.id ?? null);
    const query = category ? `?categoria=${encodeURIComponent(category.slug)}` : '';
    router.replace(`/tienda${query}`, { scroll: false });
  };

  const clearFilters = () => {
    setSelectedCategory(null);
    setSelectedGender(null);
    setSelectedMaterial('');
    setMinPrice('');
    setMaxPrice('');
    setOnlyAvailable(false);
    setMobileFiltersOpen(false);
    router.replace('/tienda', { scroll: false });
  };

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

  if (loading) {
    return (
      <div className="text-center py-5 text-daurea-espresso fs-5 fw-semibold">
        Cargando tienda D'ÁUREA... 💍
      </div>
    );
  }

  return (
    <div className="container py-5">
      <div className="row g-4 align-items-start">
        <aside className="col-12 col-xl-3" aria-label="Filtros del catálogo">
          <button
            type="button"
            className="catalog-mobile-filter-toggle d-xl-none"
            aria-expanded={mobileFiltersOpen}
            aria-controls="catalog-filter-content"
            onClick={() => setMobileFiltersOpen((isOpen) => !isOpen)}
          >
            <span>
              <i className="bi bi-sliders2 me-2" aria-hidden="true" />
              Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </span>
            <i className={`bi ${mobileFiltersOpen ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
          </button>

          <div
            id="catalog-filter-content"
            className={`catalog-filter-content${mobileFiltersOpen ? ' is-open' : ''}`}
          >
            <div className="catalog-filter-panel">
              <div className="catalog-filter-panel-header">
                <h2 className="catalog-filter-panel-title">Filtrar productos</h2>
                <button
                  type="button"
                  className="catalog-filter-clear"
                  onClick={clearFilters}
                  disabled={activeFilterCount === 0}
                >
                  Limpiar
                </button>
              </div>

              <fieldset className="catalog-filter-section">
                <legend>Categoría</legend>
                <label className="catalog-sidebar-option">
                  <input
                    className="form-check-input"
                    type="radio"
                    name="catalog-category"
                    checked={selectedCategory === null}
                    onChange={() => handleCategoryChange(null)}
                  />
                  <span>Todas</span>
                </label>
                {categories.map((category) => (
                  <label key={category.id} className="catalog-sidebar-option">
                    <input
                      className="form-check-input"
                      type="radio"
                      name="catalog-category"
                      checked={selectedCategory === category.id}
                      onChange={() => handleCategoryChange(category)}
                    />
                    <span>{category.name}</span>
                  </label>
                ))}
              </fieldset>

              <fieldset className="catalog-filter-section">
                <legend>Público</legend>
                <label className="catalog-sidebar-option">
                  <input
                    className="form-check-input"
                    type="radio"
                    name="catalog-gender"
                    checked={selectedGender === null}
                    onChange={() => setSelectedGender(null)}
                  />
                  <span>Todos los públicos</span>
                </label>
                {PRODUCT_GENDERS.map((gender) => (
                  <label key={gender.value} className="catalog-sidebar-option">
                    <input
                      className="form-check-input"
                      type="radio"
                      name="catalog-gender"
                      checked={selectedGender === gender.value}
                      onChange={() => setSelectedGender(gender.value)}
                    />
                    <span>{gender.label}</span>
                  </label>
                ))}
              </fieldset>

              <div className="catalog-filter-section">
                <label className="catalog-filter-section-title" htmlFor="catalog-material">
                  Material
                </label>
                <select
                  id="catalog-material"
                  className="form-select form-select-sm catalog-filter-select"
                  value={selectedMaterial}
                  onChange={(event) => setSelectedMaterial(event.target.value)}
                >
                  <option value="">Todos los materiales</option>
                  {materials.map((material) => (
                    <option key={material.id} value={material.id}>{material.name}</option>
                  ))}
                </select>
              </div>

              <fieldset className="catalog-filter-section">
                <legend>Precio</legend>
                <div className="row g-2">
                  <div className="col-6">
                    <label className="catalog-price-label" htmlFor="catalog-min-price">Mínimo</label>
                    <input
                      id="catalog-min-price"
                      className="form-control form-control-sm catalog-filter-select"
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      placeholder="$ 0"
                      value={minPrice}
                      onChange={(event) => setMinPrice(event.target.value)}
                    />
                  </div>
                  <div className="col-6">
                    <label className="catalog-price-label" htmlFor="catalog-max-price">Máximo</label>
                    <input
                      id="catalog-max-price"
                      className="form-control form-control-sm catalog-filter-select"
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      placeholder="Sin límite"
                      value={maxPrice}
                      onChange={(event) => setMaxPrice(event.target.value)}
                    />
                  </div>
                </div>
                {invalidPriceRange && (
                  <p className="catalog-filter-error mb-0 mt-2" role="alert">
                    El precio mínimo no puede superar el máximo.
                  </p>
                )}
              </fieldset>

              <div className="catalog-filter-section">
                <label className="catalog-sidebar-option">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    checked={onlyAvailable}
                    onChange={(event) => setOnlyAvailable(event.target.checked)}
                  />
                  <span>Solo disponibles</span>
                </label>
              </div>
            </div>
          </div>
        </aside>

        <section className="col-12 col-xl-9" aria-label="Productos">
          <p className="catalog-results-count" aria-live="polite">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'producto' : 'productos'}
          </p>
          <div className="row g-4">
            {filteredProducts.map((prod) => {
              const isFavorite = isInWishlist(prod.id);
              const quantityInCart = cart.find((item) => item.id === prod.id)?.quantity ?? 0;
              const canAddToCart = prod.stock > quantityInCart;

              const wishItem: WishlistItem = {
                id: prod.id,
                name: prod.name,
                price: prod.price,
                material: prod.material?.name || 'Joyería D\'Áurea',
                imageUrl: prod.images?.[0]?.trim() || '',
                gender: prod.gender,
              };

              return (
                <div key={prod.id} className="col-12 col-sm-6 col-lg-4">
                  <div className="card h-100 shadow-sm border-0 rounded-4 overflow-hidden bg-white d-flex flex-column justify-content-between">
                    {prod.images?.[0]?.trim() && (
                      <div className="catalog-product-image-wrap bg-light position-relative">
                        <img
                          src={prod.images[0].trim()}
                          alt={prod.name}
                          className="w-100 h-100 object-fit-cover"
                        />
                      </div>
                    )}

                    <div className="card-body d-flex flex-column p-4">
                      <div className="catalog-product-meta small text-uppercase tracking-wider text-muted fw-bold mb-2">
                        {prod.category?.name} • {prod.material?.name} • {getProductGenderLabel(prod.gender)}
                      </div>
                      <h3 className="card-title h5 fw-bold text-daurea-espresso mb-2">
                        {prod.name}
                      </h3>
                      <p className="catalog-product-description card-text text-muted small flex-grow-1 mb-4">
                        {prod.description || 'Sin descripción disponible.'}
                      </p>

                      <div className="border-top pt-3 mt-auto">
                        <div className="h5 fw-bold text-daurea-espresso mb-3">
                          ${prod.price.toLocaleString('es-CL')}
                        </div>
                        <p className={`product-stock-status${prod.stock > 0 ? ' is-available' : ' is-empty'}`}>
                          <i className={`bi ${prod.stock > 0 ? 'bi-check-circle' : 'bi-x-circle'}`} aria-hidden="true" />
                          {getProductAvailabilityLabel(prod.stock)}
                        </p>

                        <button
                          type="button"
                          onClick={() => handleAddToCart(prod)}
                          disabled={!canAddToCart}
                          className="btn btn-daurea-gold catalog-product-button w-100 py-2 text-uppercase mb-2"
                        >
                          <i className="bi bi-bag-plus me-2" aria-hidden="true" />
                          {prod.stock <= 0 ? 'Agotado' : canAddToCart ? 'Agregar al carrito' : 'Límite en carrito'}
                        </button>

                        <div className="d-flex gap-2 align-items-center">
                          <Link
                            href={`/producto/${prod.id}`}
                            className="btn btn-outline-dark catalog-product-button flex-grow-1 py-2 text-uppercase text-decoration-none text-center"
                          >
                            Ver Detalle
                          </Link>

                          <button
                            onClick={() => toggleWishlist(wishItem)}
                            className={`btn favorite-toggle-button catalog-favorite-button d-flex align-items-center justify-content-center p-0 rounded-2 ${
                              isFavorite ? 'is-active' : ''
                            }`}
                            title={isFavorite ? "Quitar de favoritos" : "Agregar a favoritos"}
                          >
                            <svg
                              className="favorite-toggle-icon"
                              viewBox="0 0 24 24"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredProducts.length === 0 && (
            <div className="text-center py-5 text-muted">
              {loadError || 'No hay productos disponibles con estos filtros.'}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}