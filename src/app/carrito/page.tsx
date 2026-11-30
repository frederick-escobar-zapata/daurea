// src/app/carrito/page.tsx
'use client';

import React from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { getProductGenderLabel } from '@/lib/product-types';

export default function CarritoPage() {
  const { cart, updateQuantity, removeFromCart, clearCart, subtotal } = useCart();
  const [customerName, setCustomerName] = React.useState('');
  const [customerPhone, setCustomerPhone] = React.useState('');
  const [shippingAddress, setShippingAddress] = React.useState('');
  const [checkoutError, setCheckoutError] = React.useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = React.useState(false);

  const handleWhatsAppCheckout = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingOrder) return;

    setCheckoutError(null);
    setSubmittingOrder(true);
    const whatsappWindow = window.open('about:blank', '_blank');
    if (!whatsappWindow) {
      setCheckoutError('Permite las ventanas emergentes para continuar por WhatsApp.');
      setSubmittingOrder(false);
      return;
    }

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          shippingAddress,
          items: cart.map((item) => ({ productId: item.id, quantity: item.quantity })),
        }),
      });
      const result = await response.json() as {
        id?: string;
        total?: number;
        error?: string;
        items?: { quantity: number; price: number; product: { name: string; material: { name: string } } }[];
      };
      if (!response.ok || !result.id || typeof result.total !== 'number' || !Array.isArray(result.items)) {
        throw new Error(result.error || 'No se pudo registrar el pedido.');
      }

      const businessPhone = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '56900000000').replace(/\D/g, '');
      const orderReference = result.id.slice(0, 8).toUpperCase();
      const itemsDescription = result.items
        .map((item) => `- ${item.quantity}x ${item.product.name} (${item.product.material.name}) - $${(item.price * item.quantity).toLocaleString('es-CL')}`)
        .join('\n');
      const message = [
        `*¡Hola D'ÁUREA!*`,
        '',
        `Quiero confirmar el pedido *#${orderReference}*:`,
        itemsDescription,
        '',
        `*Total registrado:* $${result.total.toLocaleString('es-CL')}`,
        `*Nombre:* ${customerName.trim()}`,
        `*Teléfono:* ${customerPhone.trim()}`,
        `*Dirección:* ${shippingAddress.trim()}`,
        '',
        'Quedo atenta/o para coordinar el pago por transferencia.',
      ].join('\n');

      clearCart();
      whatsappWindow.opener = null;
      whatsappWindow.location.href = `https://wa.me/${businessPhone}?text=${encodeURIComponent(message)}`;
      window.location.href = `/checkout-success?pedido=${encodeURIComponent(result.id)}`;
    } catch (error) {
      whatsappWindow.close();
      console.error('Error al registrar el pedido:', error);
      setCheckoutError(error instanceof Error ? error.message : 'No se pudo registrar el pedido.');
      setSubmittingOrder(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="container cart-empty-state py-5 text-center">
        <h2 className="font-serif fw-bold text-daurea-espresso mb-3">Tu Carrito está vacío</h2>
        <p className="text-muted mb-4">Aún no has agregado ninguna joya o accesorio a tu carro de compras.</p>
        <Link href="/tienda" className="btn btn-daurea-gold px-5 py-3 text-uppercase fw-semibold rounded-pill text-white text-decoration-none">
          Explorar Catálogo 💍
        </Link>
      </div>
    );
  }

  return (
    <div className="container py-5">
      <h1 className="font-serif fw-bold text-daurea-espresso mb-4">Carrito de Compras</h1>

      <div className="row g-5">
        {/* LISTA DE PRODUCTOS EN EL CARRITO */}
        <div className="col-12 col-lg-8">
          <div className="d-flex flex-column gap-3">
            {cart.map((item) => (
              <div key={item.id} className="card border-0 shadow-sm p-3 rounded-3 d-flex flex-row align-items-center gap-3 bg-white">
                {item.imageUrl?.trim() ? (
                  <img
                    src={item.imageUrl.trim()}
                    alt={item.name}
                    className="cart-item-image rounded-3 object-fit-cover"
                  />
                ) : (
                  <div
                    className="cart-item-image rounded-3 bg-light d-flex align-items-center justify-content-center text-muted"
                    aria-label={`Imagen no disponible para ${item.name}`}
                  >
                    <i className="bi bi-image fs-4" aria-hidden="true"></i>
                  </div>
                )}
                <div className="flex-grow-1">
                  <h5 className="fw-bold text-daurea-espresso mb-1">{item.name}</h5>
                  <span className="badge bg-light text-muted border mb-2">{item.material}</span>
                  {item.gender && (
                    <span className="badge bg-light text-muted border mb-2 ms-1">
                      {getProductGenderLabel(item.gender)}
                    </span>
                  )}
                  <p className="text-daurea-gold fw-semibold m-0">${item.price.toLocaleString('es-CL')} c/u</p>
                </div>

                {/* Controles de cantidad */}
                <div className="input-group cart-quantity-control">
                  <button 
                    className="btn btn-outline-secondary btn-sm" 
                    onClick={() => updateQuantity(item.id, item.quantity - 1)}
                  >
                    -
                  </button>
                  <input 
                    type="text" 
                    className="form-control text-center form-control-sm bg-white fw-bold" 
                    value={item.quantity} 
                    readOnly 
                  />
                  <button 
                    className="btn btn-outline-secondary btn-sm" 
                    onClick={() => updateQuantity(item.id, item.quantity + 1)}
                  >
                    +
                  </button>
                </div>

                <button 
                  className="btn btn-link text-danger fs-5 p-2" 
                  onClick={() => removeFromCart(item.id)}
                  title="Eliminar producto"
                >
                  <i className="bi bi-trash"></i>
                </button>
              </div>
            ))}
          </div>

          <div className="mt-4 d-flex justify-content-between align-items-center">
            <button className="btn btn-outline-danger btn-sm" onClick={clearCart}>
              Vaciar Carrito
            </button>
            <Link href="/tienda" className="text-decoration-none text-daurea-espresso fw-semibold">
              ← Seguir Comprando
            </Link>
          </div>
        </div>

        {/* RESUMEN DEL PEDIDO / WHATSAPP CHECKOUT */}
        <div className="col-12 col-lg-4">
          <div className="card border-0 shadow-sm p-4 rounded-4 bg-white">
            <h4 className="font-serif fw-bold text-daurea-espresso mb-4 border-bottom pb-3">Resumen de Orden</h4>
            
            <div className="d-flex justify-content-between mb-2 text-muted">
              <span>Subtotal</span>
              <span>${subtotal.toLocaleString('es-CL')}</span>
            </div>
            <div className="d-flex justify-content-between mb-3 text-muted border-bottom pb-3">
              <span>Despacho a todo Chile</span>
              <span className="text-success fw-semibold">Coordinado por interno</span>
            </div>

            <div className="d-flex justify-content-between mb-4 fw-bold fs-5 text-daurea-espresso">
              <span>Total Estimado</span>
              <span className="text-daurea-gold">${subtotal.toLocaleString('es-CL')}</span>
            </div>

            <form onSubmit={handleWhatsAppCheckout} className="d-flex flex-column gap-3">
              <div>
                <label className="form-label small fw-semibold" htmlFor="checkout-name">Nombre completo</label>
                <input
                  id="checkout-name"
                  className="form-control"
                  type="text"
                  autoComplete="name"
                  minLength={2}
                  maxLength={100}
                  required
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                />
              </div>
              <div>
                <label className="form-label small fw-semibold" htmlFor="checkout-phone">Teléfono de contacto</label>
                <input
                  id="checkout-phone"
                  className="form-control"
                  type="tel"
                  autoComplete="tel"
                  minLength={7}
                  maxLength={25}
                  required
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                />
              </div>
              <div>
                <label className="form-label small fw-semibold" htmlFor="checkout-address">Dirección de despacho</label>
                <textarea
                  id="checkout-address"
                  className="form-control"
                  rows={2}
                  autoComplete="street-address"
                  minLength={5}
                  maxLength={300}
                  required
                  value={shippingAddress}
                  onChange={(event) => setShippingAddress(event.target.value)}
                  placeholder="Calle, número, comuna y región"
                />
              </div>

              {checkoutError && <div className="alert alert-danger py-2 mb-0" role="alert">{checkoutError}</div>}

              <p className="small text-muted mb-0">
                Al continuar se registrará un pedido pendiente. El stock se descuenta al confirmar el pago.
              </p>
              <button
                type="submit"
                className="btn btn-success w-100 py-3 fw-semibold text-uppercase text-white shadow-sm rounded-2 d-flex align-items-center justify-content-center gap-2"
                style={{ backgroundColor: '#25D366', borderColor: '#25D366' }}
                disabled={submittingOrder}
              >
                {submittingOrder ? (
                  <><span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span><span>Registrando pedido…</span></>
                ) : (
                  <><i className="bi bi-whatsapp fs-5"></i><span>Finalizar por WhatsApp</span></>
                )}
              </button>
            </form>

            <div className="text-center small text-muted">
              <span>✨ Atención personalizada y segura</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}