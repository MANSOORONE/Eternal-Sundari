import { API_BASE_URL, clearAuthSession, readAuthSession } from './customerProfile';

const URL = `${API_BASE_URL}/api/v1/customer/addresses`;

function token() {
  const session = readAuthSession();
  if (!session?.access_token) throw new Error('Please sign in again to manage addresses.');
  return session.access_token;
}

async function request(path = '', options = {}) {
  if (!API_BASE_URL) throw new Error('The backend API URL is not configured.');
  const response = await fetch(`${URL}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token()}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) clearAuthSession();
    const error = new Error(data.detail || `Address request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export const listCustomerAddresses = () => request();
export const createCustomerAddress = (data) => request('', { method: 'POST', body: JSON.stringify(data) });
export const updateCustomerAddress = (id, data) => request(`/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
export const setDefaultCustomerAddress = (id) => request(`/${encodeURIComponent(id)}/default`, { method: 'POST' });
export const deleteCustomerAddress = (id) => request(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
