import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:4000/api');

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,

});

let refreshing;
api.interceptors.response.use(response => response, async error => {
  const request = error.config;
  if (error.response?.status !== 401 || request.retried ||
      ['/auth/login', '/auth/register', '/auth/refresh'].includes(request.url)) throw error;
  request.retried = true;
  try {
    refreshing ??= api.post('/auth/refresh').finally(() => { refreshing = null; });
    await refreshing;
  } catch (failure) {
    if (failure.response?.status === 401) window.dispatchEvent(new Event('session-ended'));
    throw failure;
  }
  return api(request);
});

// --- Exchange API with negotiation support ---
export const exchangeAPI = {
  getAll: () => api.get('/exchanges'),
  getById: (id) => api.get(`/exchanges/${id}`),
  create: (data) => api.post('/exchanges', data),
  accept: (id) => api.post(`/exchanges/${id}/accept`),
  counter: (id, data) => api.post(`/exchanges/${id}/counter`, data),
  decline: (id) => api.post(`/exchanges/${id}/decline`),
  getIncoming: (userId) => api.get(`/exchanges/incoming/${userId}`),
  getOutgoing: (userId) => api.get(`/exchanges/outgoing/${userId}`),
  // NEW: Buyer actions on seller counter-offer
  acceptCounter: (id) => api.post(`/exchanges/${id}/counter-accept`),
  declineCounter: (id) => api.post(`/exchanges/${id}/counter-decline`),
};

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  getProfile: () => api.get('/auth/me'),
};

export const bookAPI = {
  getAll: (filters = {}) => api.get('/books', { params: filters }),
  getById: (id) => api.get(`/books/${id}`),
  metadata: isbn => api.get('/books/metadata/' + isbn),
  getByISBN: (isbn) => api.get(`/books/isbn/${isbn}`),
  create: (data) => api.post('/books', data),
  update: (id, data) => api.patch(`/books/${id}`, data),
  delete: (id) => api.delete(`/books/${id}`),
  getUserBooks: (userId) => api.get(`/books/user/${userId}`),
};

export const transactionAPI = {
  getAll: () => api.get('/transactions'),
  getById: (id) => api.get(`/transactions/${id}`),
  getByUser: (userId) => api.get(`/transactions/user/${userId}`),
  checkout: (bookId, data) => api.post(`/transactions/checkout/${bookId}`, data),
  dispatch: (id) => api.patch(`/transactions/${id}/dispatch`),
  received: (id) => api.patch(`/transactions/${id}/received`),
};

export const chatAPI = {
  getMessages: (exchangeId) => api.get(`/chats/${exchangeId}`),
  sendMessage: (exchangeId, data) => api.post(`/chats/${exchangeId}/messages`, data),
};

export const reviewAPI = {
  create: (data) => api.post('/reviews', data),
  getByUser: (userId) => api.get(`/reviews/${userId}`),
};

export const adminAPI = {
  getUsers: () => api.get('/admin/users'),
  getBooks: () => api.get('/admin/books'),
  getAnalytics: () => api.get('/admin/analytics'),
  suspendUser: (userId) => api.patch(`/admin/users/${userId}/suspend`),
};

export default api;
