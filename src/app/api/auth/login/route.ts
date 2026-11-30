import { NextResponse } from 'next/server';
import {
  ADMIN_SESSION_TTL_SECONDS,
  clearFailedLogins,
  createAdminSessionToken,
  getAdminCredentials,
  getAdminSessionCookieName,
  getLoginRetryAfter,
  hasTrustedOrigin,
  recordFailedLogin,
  verifyAdminCredentials,
} from '@/lib/admin-auth';

const MAX_LOGIN_BODY_BYTES = 4096;

function loginError(message: string, status: number, retryAfter?: number) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  if (retryAfter) headers.set('Retry-After', String(retryAfter));
  return NextResponse.json({ error: message }, { status, headers });
}

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) {
    return loginError('Origen de solicitud no permitido.', 403);
  }

  const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    return loginError('El formato de la solicitud no es válido.', 415);
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_LOGIN_BODY_BYTES) {
    return loginError('La solicitud es demasiado grande.', 413);
  }

  let body: unknown;
  try {
    const text = await request.text();
    if (Buffer.byteLength(text) > MAX_LOGIN_BODY_BYTES) {
      return loginError('La solicitud es demasiado grande.', 413);
    }
    body = JSON.parse(text);
  } catch {
    return loginError('El cuerpo de la solicitud no es JSON válido.', 400);
  }

  if (
    !body ||
    typeof body !== 'object' ||
    !('email' in body) ||
    !('password' in body) ||
    typeof body.email !== 'string' ||
    typeof body.password !== 'string' ||
    body.email.length > 254 ||
    body.password.length > 256
  ) {
    return loginError('Ingresa un correo y una contraseña válidos.', 400);
  }

  if (!getAdminCredentials()) {
    return loginError('El acceso de administrador no está configurado en el servidor.', 503);
  }

  const email = body.email.trim().toLowerCase();
  const retryAfter = getLoginRetryAfter(request);
  if (retryAfter > 0) {
    return loginError('Demasiados intentos. Inténtalo más tarde.', 429, retryAfter);
  }

  if (!verifyAdminCredentials(email, body.password)) {
    const newRetryAfter = recordFailedLogin(request);
    return loginError(
      newRetryAfter > 0 ? 'Demasiados intentos. Inténtalo más tarde.' : 'Correo o contraseña incorrectos.',
      newRetryAfter > 0 ? 429 : 401,
      newRetryAfter || undefined
    );
  }

  clearFailedLogins(request);
  const token = createAdminSessionToken();
  if (!token) {
    return loginError('El acceso de administrador no está configurado en el servidor.', 503);
  }

  const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set(getAdminSessionCookieName(), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });
  return response;
}
