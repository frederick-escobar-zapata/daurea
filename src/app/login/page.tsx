'use client';

import { useState } from 'react';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'No se pudo iniciar sesión.');
      }

      const candidate = new URLSearchParams(window.location.search).get('next');
      let destination = '/admin/productos';
      if (candidate) {
        try {
          const target = new URL(candidate, window.location.origin);
          if (target.origin === window.location.origin) {
            destination = `${target.pathname}${target.search}${target.hash}`;
          }
        } catch {
          destination = '/admin/productos';
        }
      }
      window.location.replace(destination);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Error de conexión.');
      setSubmitting(false);
    }
  };

  return (
    <main className="container min-vh-100 d-flex align-items-center justify-content-center py-5">
      <section className="card border-0 shadow-sm rounded-4 p-4 p-md-5 w-100" style={{ maxWidth: 440 }}>
        <div className="text-center mb-4">
          <span className="inventory-eyebrow">D&apos;ÁUREA · ADMINISTRACIÓN</span>
          <h1 className="font-serif fw-bold text-daurea-espresso mt-2 mb-2">Iniciar sesión</h1>
          <p className="text-muted mb-0">Acceso exclusivo para administración.</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label className="form-label" htmlFor="admin-email">Correo</label>
            <input
              id="admin-email"
              type="email"
              className="form-control"
              autoComplete="username"
              maxLength={254}
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
            />
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="admin-password">Contraseña</label>
            <input
              id="admin-password"
              type="password"
              className="form-control"
              autoComplete="current-password"
              maxLength={256}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={submitting}
            />
          </div>
          {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
          <button type="submit" className="btn btn-daurea-gold text-white w-100 py-2" disabled={submitting}>
            {submitting ? 'Verificando…' : 'Entrar'}
          </button>
        </form>
      </section>
    </main>
  );
}
