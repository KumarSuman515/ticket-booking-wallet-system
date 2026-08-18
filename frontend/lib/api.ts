import axios from 'axios';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Redirect to login on 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ── Auth ────────────────────────────────────────────────────────────────────
export const authApi = {
  signup: (data: { name: string; email: string; password: string }) =>
    api.post('/auth/signup', data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  adminLogin: (data: { email: string; password: string }) =>
    api.post('/auth/admin/login', data),
  me: () => api.get('/auth/me'),
};

// ── Wallet ───────────────────────────────────────────────────────────────────
export const walletApi = {
  get: () => api.get('/wallet'),
  addMoney: (amount: number, idempotencyKey: string) =>
    api.post('/wallet/add', { amount }, { headers: { 'Idempotency-Key': idempotencyKey } }),
  getTransactions: (page = 1, limit = 20) =>
    api.get(`/wallet/transactions?page=${page}&limit=${limit}`),
};

// ── Events ───────────────────────────────────────────────────────────────────
export const eventsApi = {
  list: (params?: Record<string, string | number>) =>
    api.get('/events', { params }),
  get: (id: string) => api.get(`/events/${id}`),
  create: (data: unknown) => api.post('/events', data),
  update: (id: string, data: unknown) => api.put(`/events/${id}`, data),
  delete: (id: string) => api.delete(`/events/${id}`),
};

// ── Seats ────────────────────────────────────────────────────────────────────
export const seatsApi = {
  getByEvent: (eventId: string) => api.get(`/seats/event/${eventId}`),
  reserve: (eventId: string, seatIds: string[], idempotencyKey: string) =>
    api.post(
      '/seats/reserve',
      { eventId, seatIds },
      { headers: { 'Idempotency-Key': idempotencyKey } }
    ),
  release: (seatIds: string[]) => api.post('/seats/release', { seatIds }),
  bulkCreate: (eventId: string, data: Record<string, unknown>) =>
    api.post(`/seats/bulk`, { eventId, ...data }),
};

// ── Bookings ─────────────────────────────────────────────────────────────────
export const bookingsApi = {
  create: (data: { eventId: string; seatIds: string[] }, idempotencyKey: string) =>
    api.post('/bookings', data, { headers: { 'Idempotency-Key': idempotencyKey } }),
  myBookings: (page = 1, limit = 20, status?: string) =>
    api.get(`/bookings/my`, { params: { page, limit, ...(status ? { status } : {}) } }),
  get: (id: string) => api.get(`/bookings/${id}`),
  cancel: (id: string) => api.post(`/bookings/${id}/cancel`),
};

// ── Admin ─────────────────────────────────────────────────────────────────────
export const adminApi = {
  // bookings
  getAllBookings: (params?: Record<string, string | number>) =>
    api.get('/admin/bookings', { params }),
  cancelBooking: (id: string, note?: string) =>
    api.post(`/admin/bookings/${id}/cancel`, { note }),
  refundBooking: (id: string, note?: string) =>
    api.post(`/admin/bookings/${id}/refund`, { note }),
  // transactions
  getAllTransactions: (params?: Record<string, string | number>) =>
    api.get('/admin/transactions', { params }),
  // users
  getAllUsers: (params?: Record<string, string | number>) =>
    api.get('/admin/users', { params }),
};

export default api;
