// src/app/checkout-success/page.tsx
'use client';

import React from 'react';
import Link from 'next/link';

export default function CheckoutSuccessPage() {
  return (
    <div className="container py-5 text-center">
      <div className="row justify-content-center">
        <div className="col-12 col-md-8 col-lg-6">
          <div className="card border-0 shadow-sm p-5 rounded-4 bg-white">
            {/* Ícono o sello de éxito */}
            <div className="mb-4">
              <span className="display-4">✨💍✨</span>
            </div>

            <h1 className="font-serif fw-bold text-daurea-espresso mb-3">
              ¡Pedido registrado!
            </h1>

            <p className="text-muted mb-4">
              Gracias por confiar en D&apos;ÁUREA. Tu pedido quedó pendiente de pago; completa el envío del mensaje en WhatsApp para coordinar la transferencia y el despacho.
            </p>

            <div className="d-flex flex-column gap-2">
              <Link
                href="/tienda"
                className="btn btn-daurea-gold py-3 fw-semibold text-uppercase text-white rounded-2 text-decoration-none shadow-sm"
              >
                Volver al Catálogo 🛍️
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}