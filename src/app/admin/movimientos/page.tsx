'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Product } from '@/lib/product-types';

type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT';

interface InventoryMovement {
  id: string;
  type: string;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  reason: string;
  createdBy: string | null;
  createdAt: string;
  productName: string;
  product: { id: string; name: string } | null;
  order: { id: string } | null;
}

interface MovementsResponse {
  movements: InventoryMovement[];
  total: number;
  page: number;
  totalPages: number;
}

const PAGE_SIZE = 30;

const MOVEMENT_LABELS: Record<string, string> = {
  INITIAL: 'Stock inicial',
  IN: 'Entrada',
  OUT: 'Salida',
  ADJUSTMENT: 'Ajuste',
  SALE: 'Venta',
  RETURN: 'Reposición por cancelación',
};

function formatDate(value: string) {
  return new Date(value).toLocaleString('es-CL');
}

export default function AdminMovimientosPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [productId, setProductId] = useState('');
  const [type, setType] = useState<MovementType>('IN');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const selectedProduct = useMemo(
    () => products.find((product) => product.id === productId),
    [productId, products]
  );

  const loadData = useCallback(async (requestedPage: number) => {
    try {
      const [productResponse, movementResponse] = await Promise.all([
        fetch('/api/products?admin=true'),
        fetch(`/api/inventory-movements?page=${requestedPage}&limit=${PAGE_SIZE}`),
      ]);
      if (productResponse.status === 401 || movementResponse.status === 401) {
        window.location.replace('/login?next=%2Fadmin%2Fmovimientos');
        return;
      }
      setError(null);
      const [productResult, movementResult] = await Promise.all([
        productResponse.json() as Promise<Product[] | { error?: string }>,
        movementResponse.json() as Promise<MovementsResponse & { error?: string }>,
      ]);
      if (!productResponse.ok) {
        throw new Error('No se pudieron cargar los productos.');
      }
      if (!movementResponse.ok) {
        throw new Error(movementResult.error || 'No se pudieron cargar los movimientos.');
      }
      setProducts(productResult as Product[]);
      setMovements(movementResult.movements);
      setPage(movementResult.page);
      setTotal(movementResult.total);
      setTotalPages(movementResult.totalPages);
      setProductId((current) => current || (productResult as Product[])[0]?.id || '');
    } catch (loadError) {
      console.error('Error al cargar movimientos de inventario:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los movimientos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadInitialData() {
      try {
        const [productResponse, movementResponse] = await Promise.all([
          fetch('/api/products?admin=true'),
          fetch(`/api/inventory-movements?page=${page}&limit=${PAGE_SIZE}`),
        ]);
        if (productResponse.status === 401 || movementResponse.status === 401) {
          window.location.replace('/login?next=%2Fadmin%2Fmovimientos');
          return;
        }
        const [productResult, movementResult] = await Promise.all([
          productResponse.json() as Promise<Product[] | { error?: string }>,
          movementResponse.json() as Promise<MovementsResponse & { error?: string }>,
        ]);
        if (!productResponse.ok || !Array.isArray(productResult)) {
          throw new Error('No se pudieron cargar los productos.');
        }
        if (!movementResponse.ok) {
          throw new Error(movementResult.error || 'No se pudieron cargar los movimientos.');
        }
        if (!isMounted) return;
        setError(null);
        setProducts(productResult);
        setMovements(movementResult.movements);
        setPage(movementResult.page);
        setTotal(movementResult.total);
        setTotalPages(movementResult.totalPages);
        setProductId((current) => current || productResult[0]?.id || '');
      } catch (loadError) {
        console.error('Error al cargar movimientos de inventario:', loadError);
        if (isMounted) {
          setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los movimientos.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    void loadInitialData();
    return () => {
      isMounted = false;
    };
  }, [page]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch('/api/inventory-movements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          type,
          quantity: Number(quantity),
          reason,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || 'No se pudo registrar el movimiento.');
      setQuantity('');
      setReason('');
      setSuccess('Movimiento registrado y stock actualizado.');
      setLoading(true);
      if (page !== 1) setPage(1);
      else await loadData(1);
    } catch (saveError) {
      console.error('Error al registrar movimiento:', saveError);
      setError(saveError instanceof Error ? saveError.message : 'No se pudo registrar el movimiento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="container py-5 admin-data-page">
      <header className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
        <div>
          <span className="inventory-eyebrow">D&apos;ÁUREA · ADMINISTRACIÓN</span>
          <h1 className="font-serif fw-bold text-daurea-espresso mb-1">Movimientos de inventario</h1>
          <p className="text-muted mb-0">Registra entradas, salidas y ajustes con su motivo.</p>
        </div>
        <span className="admin-total-chip">{total} movimientos</span>
      </header>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {success && <div className="alert alert-success" role="status">{success}</div>}

      <section className="admin-data-panel card border-0 shadow-sm rounded-4 p-3 p-lg-4 mb-4">
        <h2 className="h5 fw-bold text-daurea-espresso mb-3">Registrar movimiento</h2>
        <form className="row g-3 align-items-end" onSubmit={handleSubmit}>
          <div className="col-12 col-md-4">
            <label htmlFor="movement-product" className="form-label small fw-semibold">Producto</label>
            <select
              id="movement-product"
              className="form-select"
              required
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              disabled={loading || products.length === 0}
            >
              {products.length === 0 && <option value="">No hay productos</option>}
              {products.map((product) => (
                <option key={product.id} value={product.id}>{product.name} · {product.stock} un.</option>
              ))}
            </select>
            {selectedProduct && <span className="form-text">Stock actual: {selectedProduct.stock} unidades</span>}
          </div>
          <div className="col-12 col-sm-6 col-md-2">
            <label htmlFor="movement-type" className="form-label small fw-semibold">Tipo</label>
            <select
              id="movement-type"
              className="form-select"
              value={type}
              onChange={(event) => {
                const nextType = event.target.value;
                if (nextType === 'IN' || nextType === 'OUT' || nextType === 'ADJUSTMENT') setType(nextType);
              }}
            >
              <option value="IN">Entrada</option>
              <option value="OUT">Salida</option>
              <option value="ADJUSTMENT">Ajuste a stock final</option>
            </select>
          </div>
          <div className="col-12 col-sm-6 col-md-2">
            <label htmlFor="movement-quantity" className="form-label small fw-semibold">
              {type === 'ADJUSTMENT' ? 'Stock final' : 'Cantidad'}
            </label>
            <input
              id="movement-quantity"
              className="form-control"
              type="number"
              min={type === 'ADJUSTMENT' ? 0 : 1}
              max="1000000"
              step="1"
              required
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </div>
          <div className="col-12 col-md-4">
            <label htmlFor="movement-reason" className="form-label small fw-semibold">Motivo</label>
            <input
              id="movement-reason"
              className="form-control"
              type="text"
              minLength={3}
              maxLength={200}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Ej.: reposición del proveedor"
            />
          </div>
          <div className="col-12 d-flex justify-content-end">
            <button type="submit" className="btn btn-daurea-gold text-white px-4" disabled={saving || loading || products.length === 0}>
              {saving ? 'Guardando…' : 'Registrar movimiento'}
            </button>
          </div>
        </form>
      </section>

      <section className="admin-data-panel card border-0 shadow-sm rounded-4 overflow-hidden">
        <div className="d-flex justify-content-between align-items-center gap-2 p-3 p-lg-4 border-bottom">
          <h2 className="h5 fw-bold text-daurea-espresso mb-0">Historial</h2>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => {
            setLoading(true);
            void loadData(page);
          }} disabled={loading}>
            Actualizar
          </button>
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th className="ps-4">Fecha</th>
                <th>Producto</th>
                <th>Movimiento</th>
                <th>Cantidad</th>
                <th>Stock</th>
                <th>Motivo</th>
                <th>Responsable</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center text-muted py-5">Cargando historial…</td></tr>
              ) : movements.length === 0 ? (
                <tr><td colSpan={7} className="text-center text-muted py-5">Aún no hay movimientos registrados.</td></tr>
              ) : movements.map((movement) => (
                <tr key={movement.id}>
                  <td className="ps-4 small text-muted">{formatDate(movement.createdAt)}</td>
                  <td className="fw-semibold">{movement.product?.name || movement.productName}</td>
                  <td><span className={`admin-movement-type type-${movement.type.toLowerCase()}`}>{MOVEMENT_LABELS[movement.type] || movement.type}</span></td>
                  <td>{movement.quantity}</td>
                  <td>{movement.stockBefore} <i className="bi bi-arrow-right mx-1 text-muted" aria-hidden="true"></i> <strong>{movement.stockAfter}</strong></td>
                  <td>{movement.reason}{movement.order && <small className="d-block text-muted">Pedido #{movement.order.id.slice(0, 8).toUpperCase()}</small>}</td>
                  <td className="small text-muted">{movement.createdBy || 'Sistema'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <footer className="d-flex justify-content-between align-items-center p-3 border-top">
            <button type="button" className="btn btn-outline-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => {
              setLoading(true);
              setPage((current) => current - 1);
            }}>Anterior</button>
            <span className="small text-muted">Página {page} de {totalPages}</span>
            <button type="button" className="btn btn-outline-secondary btn-sm" disabled={page >= totalPages || loading} onClick={() => {
              setLoading(true);
              setPage((current) => current + 1);
            }}>Siguiente</button>
          </footer>
        )}
      </section>
    </main>
  );
}
