'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  getAllowedOrderTransitions,
  ORDER_STATUS_LABELS,
  type OrderStatus,
} from '@/lib/order-types';

interface AdminOrder {
  id: string;
  customerName: string | null;
  customerPhone: string | null;
  shippingAddress: string | null;
  total: number;
  status: string;
  createdAt: string;
  cancellationReason: string | null;
  cancelledAt: string | null;
  refundStatus: 'NOT_REQUIRED' | 'PENDING' | 'REFUNDED';
  refundCompletedAt: string | null;
  items: {
    id: string;
    quantity: number;
    price: number;
    product: { id: string; name: string };
  }[];
}

interface OrdersResponse {
  orders: AdminOrder[];
  total: number;
  page: number;
  totalPages: number;
}

const PAGE_SIZE = 20;

function formatCurrency(value: number) {
  return `$${Number(value).toLocaleString('es-CL')}`;
}

function getStatusLabel(status: string) {
  return status in ORDER_STATUS_LABELS
    ? ORDER_STATUS_LABELS[status as OrderStatus]
    : status;
}

export default function AdminPedidosPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const loadOrders = useCallback(async (requestedPage: number) => {
    try {
      const response = await fetch(`/api/orders?page=${requestedPage}&limit=${PAGE_SIZE}`);
      setError(null);
      if (response.status === 401) {
        window.location.replace('/login?next=%2Fadmin%2Fpedidos');
        return;
      }
      const result = await response.json() as OrdersResponse & { error?: string };
      if (!response.ok) throw new Error(result.error || 'No se pudieron cargar los pedidos.');
      setOrders(result.orders);
      setPage(result.page);
      setTotal(result.total);
      setTotalPages(result.totalPages);
    } catch (loadError) {
      console.error('Error al cargar pedidos:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los pedidos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadInitialOrders() {
      try {
        const response = await fetch(`/api/orders?page=${page}&limit=${PAGE_SIZE}`);
        if (response.status === 401) {
          window.location.replace('/login?next=%2Fadmin%2Fpedidos');
          return;
        }
        const result = await response.json() as OrdersResponse & { error?: string };
        if (!response.ok) throw new Error(result.error || 'No se pudieron cargar los pedidos.');
        if (!isMounted) return;
        setError(null);
        setOrders(result.orders);
        setPage(result.page);
        setTotal(result.total);
        setTotalPages(result.totalPages);
      } catch (loadError) {
        console.error('Error al cargar pedidos:', loadError);
        if (isMounted) {
          setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los pedidos.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    void loadInitialOrders();
    return () => {
      isMounted = false;
    };
  }, [page]);

  const updateStatus = async (
    order: AdminOrder,
    status: OrderStatus,
    cancellationReason?: string
  ) => {
    setUpdatingOrderId(order.id);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, ...(cancellationReason ? { cancellationReason } : {}) }),
      });
      const result = await response.json() as AdminOrder & { error?: string };
      if (!response.ok) throw new Error(result.error || 'No se pudo actualizar el pedido.');
      setOrders((current) => current.map((item) => item.id === order.id ? result : item));
      setSuccess(
        status === 'PAID'
          ? 'Pedido marcado como pagado y stock descontado correctamente.'
          : status === 'CANCELLED'
            ? order.status === 'PAID'
              ? 'Pedido cancelado y stock repuesto. El reembolso queda pendiente de gestionar.'
              : 'Pedido cancelado correctamente.'
          : `Estado actualizado: ${getStatusLabel(status)}.`
      );
    } catch (updateError) {
      console.error('Error al actualizar pedido:', updateError);
      setError(updateError instanceof Error ? updateError.message : 'No se pudo actualizar el pedido.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const cancelOrder = (order: AdminOrder) => {
    const reason = window.prompt('Indica el motivo de la cancelación (3 a 200 caracteres):');
    if (reason === null) return;
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3 || trimmedReason.length > 200) {
      setError('El motivo debe tener entre 3 y 200 caracteres.');
      return;
    }

    const paymentNotice = order.status === 'PAID'
      ? '\n\nEl stock se repondrá, pero el reembolso no se procesa automáticamente.'
      : '';
    if (!window.confirm(`¿Cancelar el pedido #${order.id.slice(0, 8).toUpperCase()}?${paymentNotice}`)) return;
    void updateStatus(order, 'CANCELLED', trimmedReason);
  };

  const markRefundCompleted = async (order: AdminOrder) => {
    setUpdatingOrderId(order.id);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refundStatus: 'REFUNDED' }),
      });
      const result = await response.json() as AdminOrder & { error?: string };
      if (!response.ok) throw new Error(result.error || 'No se pudo actualizar el reembolso.');
      setOrders((current) => current.map((item) => item.id === order.id ? result : item));
      setSuccess('Reembolso registrado como realizado. Esta acción no procesa el pago.');
    } catch (refundError) {
      console.error('Error al registrar el reembolso:', refundError);
      setError(refundError instanceof Error ? refundError.message : 'No se pudo actualizar el reembolso.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  return (
    <main className="container py-5 admin-data-page">
      <header className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
        <div>
          <span className="inventory-eyebrow">D&apos;ÁUREA · ADMINISTRACIÓN</span>
          <h1 className="font-serif fw-bold text-daurea-espresso mb-1">Pedidos</h1>
          <p className="text-muted mb-0">Revisa las solicitudes y administra su estado.</p>
        </div>
        <button
          className="btn btn-outline-secondary rounded-3"
          type="button"
          onClick={() => {
            setLoading(true);
            setError(null);
            void loadOrders(page);
          }}
          disabled={loading}
        >
          <i className={`bi ${loading ? 'bi-arrow-repeat' : 'bi-arrow-clockwise'} me-2`} aria-hidden="true"></i>
          Actualizar
        </button>
      </header>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {success && <div className="alert alert-success" role="status">{success}</div>}

      <section className="admin-data-panel card border-0 shadow-sm rounded-4 overflow-hidden">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 p-3 p-lg-4 border-bottom">
          <h2 className="h5 fw-bold text-daurea-espresso mb-0">Solicitudes recibidas</h2>
          <span className="small text-muted">{total} pedidos registrados</span>
        </div>

        <div className="p-3 p-lg-4 d-flex flex-column gap-3">
          {loading ? (
            <div className="text-center text-muted py-5">
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
              Cargando pedidos…
            </div>
          ) : orders.length === 0 ? (
            <div className="text-center text-muted py-5">Aún no hay pedidos registrados.</div>
          ) : orders.map((order) => {
            const allowedTransitions = getAllowedOrderTransitions(order.status);
            const statusTransitions = allowedTransitions.filter((status) => status !== 'CANCELLED');
            const canCancel = allowedTransitions.includes('CANCELLED');
            return (
              <article className="admin-order-card" key={order.id}>
                <header className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                  <div>
                    <span className="small text-muted">Pedido #{order.id.slice(0, 8).toUpperCase()}</span>
                    <h3 className="h6 fw-bold text-daurea-espresso mt-1 mb-0">
                      {order.customerName || 'Cliente sin nombre'}
                    </h3>
                    <span className="small text-muted">
                      {new Date(order.createdAt).toLocaleString('es-CL')}
                    </span>
                  </div>
                  <div className="text-end">
                    <span className={`admin-order-status status-${order.status.toLowerCase()}`}>
                      {getStatusLabel(order.status)}
                    </span>
                    <div className="fw-bold text-daurea-gold mt-2">{formatCurrency(order.total)}</div>
                  </div>
                </header>

                <div className="row g-3">
                  <div className="col-12 col-md-4">
                    <span className="admin-data-label">Contacto</span>
                    <p className="mb-1">{order.customerPhone || 'Sin teléfono'}</p>
                    <p className="mb-0 text-muted small">{order.shippingAddress || 'Sin dirección registrada'}</p>
                  </div>
                  <div className="col-12 col-md-5">
                    <span className="admin-data-label">Productos</span>
                    <ul className="admin-order-items mb-0">
                      {order.items.map((item) => (
                        <li key={item.id}>
                          {item.quantity} × {item.product.name}
                          <span>{formatCurrency(item.price * item.quantity)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="col-12 col-md-3 d-flex flex-column align-items-stretch gap-2">
                    {statusTransitions.length > 0 && (
                      <label className="w-100 w-md-auto">
                        <span className="admin-data-label">Cambiar estado</span>
                        <select
                          className="form-select"
                          aria-label={`Cambiar estado del pedido ${order.id.slice(0, 8)}`}
                          value=""
                          disabled={updatingOrderId === order.id}
                          onChange={(event) => {
                            const nextStatus = allowedTransitions.find((status) => status === event.target.value);
                            if (nextStatus) void updateStatus(order, nextStatus);
                          }}
                        >
                          <option value="" disabled>
                            {updatingOrderId === order.id ? 'Actualizando…' : 'Seleccionar'}
                          </option>
                          {statusTransitions.map((status) => (
                            <option key={status} value={status}>{getStatusLabel(status)}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        className="btn btn-outline-danger btn-sm"
                        disabled={updatingOrderId === order.id}
                        onClick={() => cancelOrder(order)}
                      >
                        {updatingOrderId === order.id ? 'Actualizando…' : 'Cancelar pedido'}
                      </button>
                    )}
                    {order.cancellationReason && (
                      <p className="small text-muted mb-0">
                        Cancelado{order.cancelledAt ? ` el ${new Date(order.cancelledAt).toLocaleString('es-CL')}` : ''}: {order.cancellationReason}
                      </p>
                    )}
                    {order.refundStatus === 'PENDING' && (
                      <div className="alert alert-warning small p-2 mb-0">
                        Reembolso pendiente de realizar fuera de la aplicación.
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-dark w-100 mt-2"
                          disabled={updatingOrderId === order.id}
                          onClick={() => void markRefundCompleted(order)}
                        >
                          Marcar reembolso realizado
                        </button>
                      </div>
                    )}
                    {order.refundStatus === 'REFUNDED' && (
                      <span className="small text-success">
                        Reembolso registrado{order.refundCompletedAt
                          ? ` el ${new Date(order.refundCompletedAt).toLocaleString('es-CL')}`
                          : ''}.
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {totalPages > 1 && (
          <footer className="d-flex justify-content-between align-items-center p-3 border-top">
            <button type="button" className="btn btn-outline-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => {
              setLoading(true);
              setPage((current) => current - 1);
            }}>
              Anterior
            </button>
            <span className="small text-muted">Página {page} de {totalPages}</span>
            <button type="button" className="btn btn-outline-secondary btn-sm" disabled={page >= totalPages || loading} onClick={() => {
              setLoading(true);
              setPage((current) => current + 1);
            }}>
              Siguiente
            </button>
          </footer>
        )}
      </section>
    </main>
  );
}
