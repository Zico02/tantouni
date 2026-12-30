import { isInstalledApp } from './pwa';
import type { Achievement, BlockedDay, DayAvailability, Fish, Order, Product, Reservation, SeaDay } from './types';

const TOKEN_KEY = 'tantoni-admin-token';

// In a browser tab the login ends with the tab. The installed app remembers it when it is closed;
// the server still ends every login after 12 hours.
const store = () => (isInstalledApp() ? localStorage : sessionStorage);

export const adminToken = {
  get: () => {
    try { return store().getItem(TOKEN_KEY) || ''; } catch { return ''; }
  },
  set: (t: string) => {
    try { store().setItem(TOKEN_KEY, t); } catch { /* private mode */ }
  },
  clear: () => {
    try { store().removeItem(TOKEN_KEY); } catch { /* private mode */ }
  },
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

async function request<T>(url: string, init: RequestInit = {}, admin = false): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (init.body && !(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (admin) headers.Authorization = `Bearer ${adminToken.get()}`;
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 && admin) adminToken.clear();
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.error || 'error');
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const json = (body: unknown) => JSON.stringify(body);

export const api = {
  config: () => request<{ price: number; familyPrice: number; boats: number; seatsPerBoat: number; today: string }>('/api/config'),
  availability: (from: string, to: string) =>
    request<{ today: string; firstBookable: string; days: Record<string, DayAvailability> }>(`/api/availability?from=${from}&to=${to}`),
  reserve: (body: { name: string; phone: string; email: string; message: string; date: string; people: number; lang: string; formula?: 'standard' | 'family'; expectedTotal?: number }) =>
    request<{ ref: string; date: string; people: number; total: number; formula?: 'standard' | 'family'; allocation: { boat: number; seats: number }[] }>(
      '/api/reservations', { method: 'POST', body: json(body) }),
  fish: () => request<Fish[]>('/api/fish'),
  achievements: () => request<Achievement[]>('/api/achievements'),
  createAchievement: (a: Partial<Achievement>) => request<Achievement>('/api/admin/achievements', { method: 'POST', body: json(a) }, true),
  updateAchievement: (id: string, a: Partial<Achievement>) =>
    request<Achievement>(`/api/admin/achievements/${id}`, { method: 'PUT', body: json(a) }, true),
  deleteAchievement: (id: string) => request<void>(`/api/admin/achievements/${id}`, { method: 'DELETE' }, true),

  products: () => request<Product[]>('/api/products'),
  order: (body: { name: string; phone: string; email: string; city: string; address: string; note: string; lang: string; items: { id: string; size: string; qty: number }[] }) =>
    request<{ ref: string; total: number }>('/api/orders', { method: 'POST', body: json(body) }),
  createProduct: (p: Partial<Product>) => request<Product>('/api/admin/products', { method: 'POST', body: json(p) }, true),
  updateProduct: (id: string, p: Partial<Product>) => request<Product>(`/api/admin/products/${id}`, { method: 'PUT', body: json(p) }, true),
  deleteProduct: (id: string) => request<void>(`/api/admin/products/${id}`, { method: 'DELETE' }, true),
  orders: () => request<Order[]>('/api/admin/orders', {}, true),
  updateOrder: (id: string, patch: Partial<Pick<Order, 'status' | 'adminNotes'>>) =>
    request<Order>(`/api/admin/orders/${id}`, { method: 'PATCH', body: json(patch) }, true),
  deleteOrder: (id: string) => request<void>(`/api/admin/orders/${id}`, { method: 'DELETE' }, true),

  login: (password: string) => request<{ token: string }>('/api/admin/login', { method: 'POST', body: json({ password }) }),
  savePrices: (p: { person: number; family: number }) => request<{ person: number; family: number }>('/api/admin/prices', { method: 'PUT', body: json(p) }, true),
  reservations: () => request<Reservation[]>('/api/admin/reservations', {}, true),
  createReservation: (body: { name: string; phone: string; email: string; message: string; date: string; people: number; status: Reservation['status']; formula?: 'standard' | 'family'; expectedTotal?: number }) =>
    request<Reservation>('/api/admin/reservations', { method: 'POST', body: json(body) }, true),
  updateReservation: (id: string, patch: Partial<Pick<Reservation, 'status' | 'adminNotes'>>) =>
    request<Reservation>(`/api/admin/reservations/${id}`, { method: 'PATCH', body: json(patch) }, true),
  deleteReservation: (id: string) => request<void>(`/api/admin/reservations/${id}`, { method: 'DELETE' }, true),
  sea: (place: { spot: string } | { lat: number; lon: number }) =>
    request<{ spot: string | null; updated: number; days: SeaDay[]; stale?: boolean }>(`/api/admin/sea?${'spot' in place ? `spot=${place.spot}` : `lat=${place.lat}&lon=${place.lon}`}`, {}, true),
  seaSearch: (q: string) => request<{ name: string; region: string; lat: number; lon: number }[]>(`/api/admin/sea/search?q=${encodeURIComponent(q)}`, {}, true),
  blocked: () => request<BlockedDay[]>('/api/admin/blocked', {}, true),
  block: (date: string, reason: string, type: 'blocked' | 'weather' = 'blocked') =>
    request<{ date: string; affected: number }>('/api/admin/blocked', { method: 'POST', body: json({ date, reason, type }) }, true),
  unblock: (date: string) => request<void>(`/api/admin/blocked/${date}`, { method: 'DELETE' }, true),
  adminFish: () => request<Fish[]>('/api/admin/fish', {}, true), // includes archived fish
  createFish: (fish: Partial<Fish>) => request<Fish>('/api/admin/fish', { method: 'POST', body: json(fish) }, true),
  updateFish: (id: string, fish: Partial<Fish>) =>
    request<Fish>(`/api/admin/fish/${id}`, { method: 'PUT', body: json(fish) }, true),
  reorderFish: (ids: string[]) => request<void>('/api/admin/fish-order', { method: 'PUT', body: json({ ids }) }, true),
  deleteFish: (id: string) => request<void>(`/api/admin/fish/${id}`, { method: 'DELETE' }, true),
  upload: (file: File) => {
    const fd = new FormData();
    fd.append('image', file);
    return request<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd }, true);
  },
};
