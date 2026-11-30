import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

const SESSION_TTL_SECONDS = 8 * 60 * 60;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;
const MAX_RATE_LIMIT_ENTRIES = 10_000;

interface AdminCredentials {
  email: string;
  password: string;
  secret: string;
}

interface AdminSessionPayload {
  sub: string;
  iat: number;
  exp: number;
  credentialFingerprint: string;
}

interface FailedLoginState {
  attempts: number;
  windowStartedAt: number;
  blockedUntil: number;
}

const failedLogins = new Map<string, FailedLoginState>();

export function getAdminSessionCookieName() {
  return process.env.NODE_ENV === 'production'
    ? '__Host-daurea-admin-session'
    : 'daurea-admin-session';
}

export function getAdminCredentials(): AdminCredentials | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.AUTH_SECRET;

  if (!email || !password || password.length < 16 || !secret || Buffer.byteLength(secret) < 32) {
    return null;
  }

  return { email, password, secret };
}

function constantTimeEqual(left: string, right: string) {
  const leftHash = createHash('sha256').update(left).digest();
  const rightHash = createHash('sha256').update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

function fingerprintPassword(password: string) {
  return createHash('sha256').update(password).digest('hex');
}

export function verifyAdminCredentials(email: string, password: string) {
  const credentials = getAdminCredentials();
  if (!credentials) return false;

  const emailMatches = constantTimeEqual(email.trim().toLowerCase(), credentials.email);
  const passwordMatches = constantTimeEqual(password, credentials.password);
  return emailMatches && passwordMatches;
}

export function createAdminSessionToken() {
  const credentials = getAdminCredentials();
  if (!credentials) return null;

  const issuedAt = Math.floor(Date.now() / 1000);
  const payload: AdminSessionPayload = {
    sub: credentials.email,
    iat: issuedAt,
    exp: issuedAt + SESSION_TTL_SECONDS,
    credentialFingerprint: fingerprintPassword(credentials.password),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', credentials.secret)
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

export function verifyAdminSessionToken(token: string | undefined) {
  const credentials = getAdminCredentials();
  if (!credentials || !token || token.length > 1024) return false;

  const [encodedPayload, encodedSignature, ...extraParts] = token.split('.');
  if (
    !encodedPayload ||
    !encodedSignature ||
    extraParts.length > 0 ||
    !/^[A-Za-z0-9_-]+$/.test(encodedPayload) ||
    !/^[A-Za-z0-9_-]+$/.test(encodedSignature)
  ) {
    return false;
  }

  const expectedSignature = createHmac('sha256', credentials.secret)
    .update(encodedPayload)
    .digest();
  const providedSignature = Buffer.from(encodedSignature, 'base64url');
  if (
    expectedSignature.length !== providedSignature.length ||
    !timingSafeEqual(expectedSignature, providedSignature)
  ) {
    return false;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<AdminSessionPayload>;
    const now = Math.floor(Date.now() / 1000);
    return (
      payload.sub === credentials.email &&
      typeof payload.iat === 'number' &&
      Number.isInteger(payload.iat) &&
      typeof payload.exp === 'number' &&
      Number.isInteger(payload.exp) &&
      payload.iat <= now + 60 &&
      payload.exp > now &&
      payload.exp === payload.iat + SESSION_TTL_SECONDS &&
      payload.credentialFingerprint === fingerprintPassword(credentials.password)
    );
  } catch {
    return false;
  }
}

function getSessionTokenFromRequest(request: Request) {
  const cookieName = `${getAdminSessionCookieName()}=`;
  const cookie = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(cookieName));

  return cookie?.slice(cookieName.length);
}

export function hasAdminSession(request: Request) {
  return verifyAdminSessionToken(getSessionTokenFromRequest(request));
}

export function getAdminSessionEmail(request: Request) {
  const token = getSessionTokenFromRequest(request);
  if (!verifyAdminSessionToken(token) || !token) return null;

  try {
    const encodedPayload = token.split('.')[0];
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<AdminSessionPayload>;
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

export function hasTrustedOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;

  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    if (originUrl.origin === requestUrl.origin) return true;

    const host = request.headers.get('host');
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim().toLowerCase();
    const protocol =
      forwardedProto === 'http' || forwardedProto === 'https'
        ? `${forwardedProto}:`
        : requestUrl.protocol;

    return host !== null && originUrl.host === host.toLowerCase() && originUrl.protocol === protocol;
  } catch {
    return false;
  }
}

export function authorizeAdminRequest(request: Request, requireOrigin = false) {
  if (requireOrigin && !hasTrustedOrigin(request)) {
    return NextResponse.json(
      { error: 'Origen de solicitud no permitido.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!hasAdminSession(request)) {
    return NextResponse.json(
      { error: 'Debes iniciar sesión como administrador.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return null;
}

function rateLimitKey(request: Request) {
  const forwardedIp =
    request.headers.get('x-real-ip')?.trim() ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';
  return createHash('sha256').update(forwardedIp.slice(0, 128)).digest('hex');
}

function pruneFailedLogins(now: number) {
  for (const [key, state] of failedLogins) {
    if (state.windowStartedAt + LOGIN_WINDOW_MS <= now && state.blockedUntil <= now) {
      failedLogins.delete(key);
    }
  }

  while (failedLogins.size > MAX_RATE_LIMIT_ENTRIES) {
    const oldestKey = failedLogins.keys().next().value;
    if (!oldestKey) break;
    failedLogins.delete(oldestKey);
  }
}

export function getLoginRetryAfter(request: Request) {
  const now = Date.now();
  pruneFailedLogins(now);
  const state = failedLogins.get(rateLimitKey(request));
  if (!state || state.blockedUntil <= now) return 0;
  return Math.ceil((state.blockedUntil - now) / 1000);
}

export function recordFailedLogin(request: Request) {
  const now = Date.now();
  const key = rateLimitKey(request);
  const previous = failedLogins.get(key);
  const state =
    !previous || previous.windowStartedAt + LOGIN_WINDOW_MS <= now
      ? { attempts: 1, windowStartedAt: now, blockedUntil: 0 }
      : { ...previous, attempts: previous.attempts + 1 };

  if (state.attempts >= MAX_LOGIN_ATTEMPTS) {
    state.blockedUntil = now + LOGIN_WINDOW_MS;
  }

  failedLogins.delete(key);
  failedLogins.set(key, state);
  pruneFailedLogins(now);
  return state.blockedUntil > now
    ? Math.ceil((state.blockedUntil - now) / 1000)
    : 0;
}

export function clearFailedLogins(request: Request) {
  failedLogins.delete(rateLimitKey(request));
}

export const ADMIN_SESSION_TTL_SECONDS = SESSION_TTL_SECONDS;
