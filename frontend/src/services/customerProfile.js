/** Customer account API helpers. Tokens are held in sessionStorage for this MVP. */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const API_PREFIX = `${API_BASE_URL}/api/v1`;
export const AUTH_SESSION_KEY = 'es_auth_session_v1';

async function request(path, options = {}) {
  if (!API_BASE_URL) throw new Error('The backend API URL is not configured.');
  const response = await fetch(`${API_PREFIX}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const payload = await response.json();
      if (payload?.detail) message = payload.detail;
    } catch { /* Use the status fallback. */ }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

export function readAuthSession() {
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(session) {
  sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
}

export function clearAuthSession() {
  sessionStorage.removeItem(AUTH_SESSION_KEY);
}

export async function signUpCustomer({ email, password, full_name, phone }) {
  return request('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password, full_name, phone }),
  });
}

export async function signInCustomer({ email, password }) {
  const session = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  saveAuthSession(session);
  return session;
}

export async function getMyProfile() {
  const session = readAuthSession();
  if (!session?.access_token) throw new Error('Please sign in to view your account.');
  try {
    return await request('/customer/profile', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
  } catch (error) {
    if (error.status === 401) clearAuthSession();
    throw error;
  }
}

export async function updateMyProfile(values) {
  const session = readAuthSession();
  if (!session?.access_token) throw new Error('Your session has expired. Please sign in again.');
  try {
    return await request('/customer/profile', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(values),
    });
  } catch (error) {
    if (error.status === 401) clearAuthSession();
    throw error;
  }
}

// Alternate sign-in helpers. Disabled unless both frontend and backend are configured.
export const alternateAuthEnabled = import.meta.env.VITE_PHASE1_AUTH_ENABLED === 'true';

function requireAlternateAuth() {
  if (!alternateAuthEnabled) throw new Error('Alternative sign-in is not enabled.');
}

export async function startCustomerOtp(destination) {
  requireAlternateAuth();
  return request('/auth/otp/start', { method: 'POST', body: JSON.stringify(destination) });
}

export async function verifyCustomerOtp(destination, token) {
  requireAlternateAuth();
  const session = await request('/auth/otp/verify', {
    method: 'POST', body: JSON.stringify({ ...destination, token })
  });
  saveAuthSession(session);
  return session;
}

export async function getGoogleChallenge() {
  requireAlternateAuth();
  return request('/auth/google/challenge', { method: 'POST' });
}

export async function signInWithGoogleCredential(id_token, nonce) {
  requireAlternateAuth();
  const session = await request('/auth/google', { method: 'POST', body: JSON.stringify({ id_token, nonce }) });
  saveAuthSession(session);
  return session;
}
