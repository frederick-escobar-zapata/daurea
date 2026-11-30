// src/app/admin/productos/page.tsx
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  getProductGenderLabel,
  PRODUCT_GENDERS,
  type CategoryOption,
  type MaterialOption,
  type Product,
  type ProductGender,
} from '@/lib/product-types';

async function fetchInventoryData() {
  const [productResponse, categoryResponse, materialResponse] = await Promise.all([
    fetch('/api/products?admin=true&includeArchived=true'),
    fetch('/api/categories?admin=true'),
    fetch('/api/materials'),
  ]);
  if (
    productResponse.status === 401 ||
    categoryResponse.status === 401 ||
    materialResponse.status === 401
  ) {
    window.location.replace('/login?next=%2Fadmin%2Fproductos');
    throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
  }
  if (!productResponse.ok || !categoryResponse.ok || !materialResponse.ok) {
    throw new Error('No se pudo cargar el inventario y sus opciones.');
  }

  const [products, categories, materials] = await Promise.all([
    productResponse.json() as Promise<Product[]>,
    categoryResponse.json() as Promise<CategoryOption[]>,
    materialResponse.json() as Promise<MaterialOption[]>,
  ]);

  return { products, categories, materials };
}

export default function AdminProductosPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [materials, setMaterials] = useState<MaterialOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showModal, setShowModal] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [changingProductStatusId, setChangingProductStatusId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState<ProductGender | ''>('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out' | 'available'>('all');
  const [productStatusFilter, setProductStatusFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState<{
    name: string;
    description: string;
    price: string;
    stock: string;
    gender: ProductGender;
    materialId: string;
    categoryId: string;
    imageUrl: string;
  }>({
    name: '',
    description: '',
    price: '',
    stock: '',
    gender: 'UNISEX',
    materialId: '',
    categoryId: '',
    imageUrl: ''
  });

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchInventoryData();
      setProducts(data.products);
      setCategories(data.categories);
      setMaterials(data.materials);
    } catch (error) {
      console.error('Error al cargar el inventario:', error);
      setLoadError(error instanceof Error ? error.message : 'No se pudo cargar el inventario.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadInitialInventory() {
      try {
        const data = await fetchInventoryData();
        if (!isMounted) return;
        setProducts(data.products);
        setCategories(data.categories);
        setMaterials(data.materials);
      } catch (error) {
        console.error('Error al cargar el inventario:', error);
        if (isMounted) {
          setLoadError(error instanceof Error ? error.message : 'No se pudo cargar el inventario.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    void loadInitialInventory();
    return () => {
      isMounted = false;
    };
  }, []);

  const refreshInventory = () => {
    void loadInventory();
  };

  const filteredProducts = products.filter((product) => {
    const query = search.trim().toLocaleLowerCase('es-CL');
    const matchesSearch =
      !query ||
      [product.name, product.description ?? '', product.category.name, product.material.name]
        .join(' ')
        .toLocaleLowerCase('es-CL')
        .includes(query);
    const matchesCategory = !categoryFilter || product.category.id === categoryFilter;
    const matchesGender = !genderFilter || product.gender === genderFilter;
    const matchesStatus =
      productStatusFilter === 'all' ||
      (productStatusFilter === 'active' && product.isActive) ||
      (productStatusFilter === 'archived' && !product.isActive);
    const matchesStock =
      stockFilter === 'all' ||
      (stockFilter === 'low' && product.stock > 0 && product.stock <= 3) ||
      (stockFilter === 'out' && product.stock === 0) ||
      (stockFilter === 'available' && product.stock > 0);

    return matchesSearch && matchesCategory && matchesGender && matchesStock && matchesStatus;
  });

  const activeProducts = products.filter((product) => product.isActive);
  const archivedProducts = products.length - activeProducts.length;
  const hasOnlyArchivedProducts = products.length > 0 && activeProducts.length === 0;
  const lowStockCount = activeProducts.filter((product) => product.stock > 0 && product.stock <= 3).length;
  const outOfStockCount = activeProducts.filter((product) => product.stock === 0).length;
  const totalUnits = activeProducts.reduce((total, product) => total + product.stock, 0);
  const inventoryValue = activeProducts.reduce(
    (total, product) => total + product.price * product.stock,
    0
  );
  const hasActiveFilters = Boolean(
    search || categoryFilter || genderFilter || stockFilter !== 'all' || productStatusFilter !== 'active'
  );

  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('');
    setGenderFilter('');
    setStockFilter('all');
    setProductStatusFilter('active');
  };

  const handleOpenModal = (product?: Product) => {
    setFormError(null);
    setSuccessMessage(null);
    if (product) {
      setEditingProduct(product);
      setFormData({
        name: product.name,
        description: product.description || '',
        price: product.price.toString(),
        stock: product.stock.toString(),
        gender: product.gender,
        materialId: product.material.id,
        categoryId: product.category.id,
        imageUrl: product.images[0] || '',
      });
    } else {
      setEditingProduct(null);
      setFormData({
        name: '',
        description: '',
        price: '',
        stock: '',
        gender: 'UNISEX',
        materialId: materials[0]?.id || '',
        categoryId: categories[0]?.id || '',
        imageUrl: '',
      });
    }
    setShowModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    setSuccessMessage(null);
    try {
      const url = editingProduct 
        ? `/api/products/${editingProduct.id}` 
        : '/api/products';
      
      const method = editingProduct ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method: method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name,
          description: formData.description,
          price: Number(formData.price),
          stock: Number(formData.stock),
          gender: formData.gender,
          materialId: formData.materialId,
          categoryId: formData.categoryId,
          imageUrl: formData.imageUrl,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'No se pudo guardar el producto.');
      }

      const savedProduct = result as Product;
      setProducts((current) => {
        const alreadyExists = current.some((product) => product.id === savedProduct.id);
        return alreadyExists
          ? current.map((product) => product.id === savedProduct.id ? savedProduct : product)
          : [savedProduct, ...current];
      });
      setShowModal(false);
      setSuccessMessage(editingProduct ? 'Producto actualizado correctamente.' : 'Producto creado correctamente.');
    } catch (error) {
      console.error('Error en la petición:', error);
      setFormError(error instanceof Error ? error.message : 'Error de conexión con el servidor.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleProductStatus = async (product: Product) => {
    const activating = !product.isActive;
    const confirmation = activating
      ? `¿Restaurar "${product.name}"? Volverá a aparecer en la tienda.`
      : `¿Archivar "${product.name}"? Dejará de aparecer en la tienda y se conservará en los pedidos anteriores.`;
    if (!confirm(confirmation)) return;

    setChangingProductStatusId(product.id);
    setSuccessMessage(null);
    setLoadError(null);
    try {
      const response = await fetch(`/api/products/${product.id}`, {
        method: activating ? 'PATCH' : 'DELETE',
        ...(activating
          ? {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ isActive: true }),
            }
          : {}),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'No se pudo actualizar el producto.');
      }

      setProducts((current) =>
        current.map((item) => item.id === product.id ? { ...item, isActive: activating } : item)
      );
      setSuccessMessage(activating ? 'Producto restaurado correctamente.' : 'Producto archivado correctamente.');
    } catch (error) {
      console.error('Error al cambiar el estado del producto:', error);
      setLoadError(error instanceof Error ? error.message : 'Error al actualizar el producto.');
    } finally {
      setChangingProductStatusId(null);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        throw new Error('No se pudo cerrar la sesión.');
      }
      window.location.replace('/login');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
      setLoadError(error instanceof Error ? error.message : 'No se pudo cerrar la sesión.');
      setLoggingOut(false);
    }
  };

  return (
    <div className="container py-5 inventory-page">
      <header className="inventory-header d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <span className="inventory-eyebrow">D&apos;ÁUREA · ADMINISTRACIÓN</span>
          <h1 className="font-serif fw-bold text-daurea-espresso mb-1">Inventario</h1>
          <p className="text-muted m-0">Gestiona productos, precios y existencias desde un solo lugar.</p>
        </div>
        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary rounded-3"
            onClick={refreshInventory}
            disabled={loading}
          >
            <i className={`bi ${loading ? 'bi-arrow-repeat' : 'bi-arrow-clockwise'} me-2`} aria-hidden="true"></i>
            Actualizar
          </button>
          <button
            type="button"
            className="btn btn-daurea-gold text-white fw-semibold px-4 py-2 rounded-3 shadow-sm"
            onClick={() => handleOpenModal()}
            disabled={loading || categories.length === 0 || materials.length === 0}
          >
            <i className="bi bi-plus-lg me-2" aria-hidden="true"></i>
            Nuevo producto
          </button>
          <button
            type="button"
            className="btn btn-outline-danger rounded-3"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
          >
            {loggingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </button>
        </div>
      </header>

      {successMessage && (
        <div className="alert alert-success d-flex justify-content-between align-items-center" role="status">
          <span>{successMessage}</span>
          <button type="button" className="btn-close" aria-label="Cerrar" onClick={() => setSuccessMessage(null)} />
        </div>
      )}

      {loadError && (
        <div className="alert alert-danger d-flex flex-wrap justify-content-between align-items-center gap-2" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={refreshInventory}>
            Reintentar
          </button>
        </div>
      )}

      <section className="row g-3 mb-4" aria-label="Resumen del inventario">
        <div className="col-6 col-xl">
          <div className="inventory-stat-card">
            <span className="inventory-stat-icon"><i className="bi bi-gem" aria-hidden="true"></i></span>
            <div><span className="inventory-stat-label">Productos activos</span><strong>{activeProducts.length}</strong></div>
          </div>
        </div>
        <div className="col-6 col-xl">
          <div className="inventory-stat-card">
            <span className="inventory-stat-icon"><i className="bi bi-archive" aria-hidden="true"></i></span>
            <div><span className="inventory-stat-label">Productos archivados</span><strong>{archivedProducts}</strong></div>
          </div>
        </div>
        <div className="col-6 col-xl">
          <div className="inventory-stat-card">
            <span className="inventory-stat-icon"><i className="bi bi-box-seam" aria-hidden="true"></i></span>
            <div><span className="inventory-stat-label">Unidades en stock</span><strong>{totalUnits.toLocaleString('es-CL')}</strong></div>
          </div>
        </div>
        <div className="col-6 col-xl">
          <div className={`inventory-stat-card ${lowStockCount + outOfStockCount > 0 ? 'is-warning' : ''}`}>
            <span className="inventory-stat-icon"><i className="bi bi-exclamation-circle" aria-hidden="true"></i></span>
            <div><span className="inventory-stat-label">Requieren atención</span><strong>{lowStockCount + outOfStockCount}</strong></div>
          </div>
        </div>
        <div className="col-6 col-xl">
          <div className="inventory-stat-card">
            <span className="inventory-stat-icon"><i className="bi bi-cash-coin" aria-hidden="true"></i></span>
            <div><span className="inventory-stat-label">Valor potencial del stock</span><strong>${inventoryValue.toLocaleString('es-CL')}</strong></div>
          </div>
        </div>
      </section>

      <section className="inventory-panel card border-0 shadow-sm rounded-4 bg-white overflow-hidden">
        <div className="inventory-toolbar p-3 p-lg-4 border-bottom">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
            <div>
              <h2 className="h5 fw-bold text-daurea-espresso mb-1">Productos</h2>
              <span className="small text-muted">{filteredProducts.length} de {products.length} productos</span>
            </div>
            {hasActiveFilters && (
              <button type="button" className="btn btn-link btn-sm text-daurea-espresso" onClick={clearFilters}>
                Limpiar filtros
              </button>
            )}
          </div>
          <div className="row g-2">
            <div className="col-12 col-lg-4">
              <label className="visually-hidden" htmlFor="inventory-search">Buscar productos</label>
              <div className="input-group">
                <span className="input-group-text bg-white"><i className="bi bi-search" aria-hidden="true"></i></span>
                <input
                  id="inventory-search"
                  className="form-control"
                  type="search"
                  placeholder="Buscar por nombre, categoría o material"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <div className="col-12 col-sm-4 col-lg-2">
              <label className="visually-hidden" htmlFor="inventory-category">Filtrar por categoría</label>
              <select id="inventory-category" className="form-select" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="">Todas las categorías</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
            <div className="col-12 col-sm-4 col-lg-2">
              <label className="visually-hidden" htmlFor="inventory-gender">Filtrar por público</label>
              <select
                id="inventory-gender"
                className="form-select"
                value={genderFilter}
                onChange={(event) => {
                  const selected = PRODUCT_GENDERS.find((option) => option.value === event.target.value);
                  setGenderFilter(selected?.value ?? '');
                }}
              >
                <option value="">Todos los públicos</option>
                {PRODUCT_GENDERS.map((gender) => <option key={gender.value} value={gender.value}>{gender.label}</option>)}
              </select>
            </div>
            <div className="col-12 col-sm-4 col-lg-2">
              <label className="visually-hidden" htmlFor="inventory-stock">Filtrar por stock</label>
              <select
                id="inventory-stock"
                className="form-select"
                value={stockFilter}
                onChange={(event) => {
                  const selected = event.target.value;
                  if (selected === 'all' || selected === 'low' || selected === 'out' || selected === 'available') {
                    setStockFilter(selected);
                  }
                }}
              >
                <option value="all">Todo el stock</option>
                <option value="available">Disponible</option>
                <option value="low">Stock bajo (1–3)</option>
                <option value="out">Agotados</option>
              </select>
            </div>
            <div className="col-12 col-sm-4 col-lg-2">
              <label className="visually-hidden" htmlFor="inventory-product-status">Filtrar por estado</label>
              <select
                id="inventory-product-status"
                className="form-select"
                value={productStatusFilter}
                onChange={(event) => {
                  const selected = event.target.value;
                  if (selected === 'all' || selected === 'active' || selected === 'archived') {
                    setProductStatusFilter(selected);
                  }
                }}
              >
                <option value="all">Todos los estados</option>
                <option value="active">Activos</option>
                <option value="archived">Archivados</option>
              </select>
            </div>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 inventory-table">
            <thead className="table-light text-uppercase fs-7 text-muted">
              <tr>
                <th className="ps-3 text-center">N°</th>
                <th className="ps-4">Producto</th>
                <th>Público</th>
                <th>Material</th>
                <th>Categoría</th>
                <th>Precio</th>
                <th>Stock</th>
                <th className="text-end pe-4">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-5 text-muted">
                    <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                    Cargando inventario...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-5">
                    <div className="inventory-empty-icon"><i className="bi bi-search" aria-hidden="true"></i></div>
                    <p className="fw-semibold text-daurea-espresso mb-1">
                      {products.length === 0
                        ? 'Aún no hay productos'
                        : hasOnlyArchivedProducts && productStatusFilter === 'active'
                          ? 'No hay productos activos'
                          : 'No encontramos productos'}
                    </p>
                    <p className="small text-muted mb-3">
                      {products.length === 0
                        ? 'Agrega el primer producto para comenzar.'
                        : hasOnlyArchivedProducts && productStatusFilter === 'active'
                          ? 'Puedes revisar los productos archivados y restaurar el que corresponda.'
                          : 'Prueba con otros filtros o términos de búsqueda.'}
                    </p>
                    {products.length === 0 ? (
                      <button
                        type="button"
                        className="btn btn-daurea-gold text-white"
                        onClick={() => handleOpenModal()}
                        disabled={categories.length === 0 || materials.length === 0}
                      >
                        Crear primer producto
                      </button>
                    ) : hasOnlyArchivedProducts && productStatusFilter === 'active' ? (
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        onClick={() => {
                          setSearch('');
                          setCategoryFilter('');
                          setGenderFilter('');
                          setStockFilter('all');
                          setProductStatusFilter('archived');
                        }}
                      >
                        Ver productos archivados
                      </button>
                    ) : (
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={clearFilters}>
                        Limpiar filtros
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product, index) => (
                  <tr key={product.id} className={product.isActive ? undefined : 'table-light'}>
                    <td className="ps-3 text-center text-muted small">{index + 1}</td>
                    <td className="ps-4">
                      <div className="d-flex align-items-center gap-3">
                        <img className="inventory-product-image" src={product.images[0]} alt="" />
                        <div>
                          <div className="fw-semibold text-daurea-espresso">
                            {product.name}{' '}
                            <span className={`badge ${product.isActive ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary'}`}>
                              {product.isActive ? 'Activo' : 'Archivado'}
                            </span>
                          </div>
                          <small className="text-muted d-block inventory-description">
                            {product.description || 'Sin descripción'}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td><span className="inventory-gender-badge">{getProductGenderLabel(product.gender)}</span></td>
                    <td>
                      <span className="badge bg-light text-muted border">{product.material.name}</span>
                    </td>
                    <td>{product.category.name}</td>
                    <td className="fw-semibold text-daurea-gold">${Number(product.price).toLocaleString('es-CL')}</td>
                    <td>
                      <span className={`inventory-stock-badge ${product.stock === 0 ? 'is-empty' : product.stock <= 3 ? 'is-low' : 'is-available'}`}>
                        <span aria-hidden="true"></span>
                        {product.stock} un.
                      </span>
                    </td>
                    <td className="text-end pe-4">
                      <button
                        type="button"
                        className="btn btn-sm btn-light inventory-action-button me-1"
                        onClick={() => handleOpenModal(product)}
                        title={`Editar ${product.name}`}
                        aria-label={`Editar ${product.name}`}
                        disabled={changingProductStatusId === product.id}
                      >
                        <i className="bi bi-pencil" aria-hidden="true"></i>
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm btn-light inventory-action-button ${product.isActive ? 'text-danger' : 'text-success'}`}
                        onClick={() => void handleToggleProductStatus(product)}
                        title={`${product.isActive ? 'Archivar' : 'Restaurar'} ${product.name}`}
                        aria-label={`${product.isActive ? 'Archivar' : 'Restaurar'} ${product.name}`}
                        disabled={changingProductStatusId === product.id}
                      >
                        {changingProductStatusId === product.id
                          ? <span className="spinner-border spinner-border-sm" role="status" aria-label="Actualizando" />
                          : <i className={`bi ${product.isActive ? 'bi-archive' : 'bi-arrow-counterclockwise'}`} aria-hidden="true"></i>}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* MODAL CREAR / EDITAR */}
      {showModal && (
        <div className="inventory-modal-backdrop" role="presentation">
          <div className="inventory-modal" role="dialog" aria-modal="true" aria-labelledby="inventory-modal-title">
            <div className="inventory-modal-header">
              <div>
                <span className="inventory-eyebrow">{editingProduct ? 'ACTUALIZACIÓN' : 'NUEVO REGISTRO'}</span>
                <h2 id="inventory-modal-title" className="font-serif fw-bold text-daurea-espresso mb-0">
                  {editingProduct ? 'Editar producto' : 'Agregar producto'}
                </h2>
              </div>
              <button
                type="button"
                className="btn-close"
                aria-label="Cerrar"
                onClick={() => setShowModal(false)}
                disabled={saving}
              />
            </div>
              <form onSubmit={handleSaveProduct}>
                <div className="inventory-modal-body">
                  {formError && <div className="alert alert-danger py-2" role="alert">{formError}</div>}
                  <div className="mb-3">
                    <label className="form-label small fw-bold text-muted" htmlFor="product-name">Nombre del producto</label>
                    <input 
                      id="product-name"
                      type="text" 
                      className="form-control" 
                      lang="es"
                      spellCheck={true}
                      required
                      maxLength={120}
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Ej.: Anillo solitario de plata"
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-bold text-muted" htmlFor="product-description">Detalle del producto</label>
                    <textarea
                      id="product-description"
                      className="form-control"
                      lang="es"
                      spellCheck={true}
                      rows={3}
                      maxLength={1000}
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Describe el diseño, acabado u otros detalles importantes."
                    />
                  </div>
                  <div className="row">
                    <div className="col-md-6 mb-3">
                      <label className="form-label small fw-bold text-muted" htmlFor="product-price">Precio (CLP)</label>
                      <input 
                        id="product-price"
                        type="number" 
                        className="form-control" 
                        required
                        min="0"
                        step="1"
                        value={formData.price}
                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                        placeholder="24990"
                      />
                    </div>
                    <div className="col-md-6 mb-3">
                      <label className="form-label small fw-bold text-muted" htmlFor="product-stock">Stock</label>
                      <input 
                        id="product-stock"
                        type="number" 
                        className="form-control" 
                        required
                        min="0"
                        step="1"
                        value={formData.stock}
                        onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                        placeholder="10"
                      />
                    </div>
                  </div>
                  <div className="row">
                    <div className="col-md-4 mb-3">
                      <label className="form-label small fw-bold text-muted" htmlFor="product-gender">Público</label>
                      <select
                        id="product-gender"
                        className="form-select"
                        required
                        value={formData.gender}
                        onChange={(e) => {
                          const selected = PRODUCT_GENDERS.find(
                            (option) => option.value === e.target.value
                          );
                          if (selected) setFormData({ ...formData, gender: selected.value });
                        }}
                      >
                        {PRODUCT_GENDERS.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label small fw-bold text-muted" htmlFor="product-material">Material</label>
                      <select
                        id="product-material"
                        className="form-select"
                        required
                        value={formData.materialId}
                        onChange={(e) => setFormData({ ...formData, materialId: e.target.value })}
                      >
                        <option value="" disabled>Selecciona un material</option>
                        {materials.map((material) => (
                          <option key={material.id} value={material.id}>{material.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label small fw-bold text-muted" htmlFor="product-category">Categoría</label>
                      <select
                        id="product-category"
                        className="form-select"
                        required
                        value={formData.categoryId}
                        onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                      >
                        <option value="" disabled>Selecciona una categoría</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>{category.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-bold text-muted" htmlFor="product-image-url">URL de la imagen</label>
                    <input 
                      id="product-image-url"
                      type="url"
                      className="form-control" 
                      value={formData.imageUrl}
                      onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                      placeholder="https://..."
                    />
                    {formData.imageUrl.trim() && (
                      <div className="inventory-image-preview mt-3">
                        <img src={formData.imageUrl.trim()} alt="Vista previa del producto" />
                      </div>
                    )}
                  </div>
                </div>
                <div className="inventory-modal-footer">
                  <button type="button" className="btn btn-light" onClick={() => setShowModal(false)} disabled={saving}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-daurea-gold text-white fw-semibold" disabled={saving}>
                    {saving && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>}
                    {saving ? 'Guardando...' : editingProduct ? 'Guardar cambios' : 'Crear producto'}
                  </button>
                </div>
              </form>
          </div>
        </div>
      )}
    </div>
  );
}