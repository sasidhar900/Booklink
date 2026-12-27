import axios from 'axios';

export const API_URL = import.meta.env.MODE === 'demo' ? '/api' : import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:4000/api');

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 60000,

});

if (location.pathname === '/practice-reader') {
  sessionStorage.setItem('practiceReader', '1');
  history.replaceState(null, '', '/dashboard');
}
export const practiceReader = sessionStorage.getItem('practiceReader') === '1';
if (practiceReader) api.defaults.headers.common['X-Demo-Reader'] = '1';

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
  getIncoming: id => api.get('/exchanges/incoming/' + id),
  getOutgoing: id => api.get('/exchanges/outgoing/' + id),
  respond: (id, action, data) => api.post('/exchanges/' + id + '/' + action, data),
};

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  getProfile: () => api.get('/auth/me'),
};

export const bookAPI = {
  library: () => api.get('/books/library'),
  report: (id, reason) => api.post('/books/' + id + '/report', { reason }),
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
  handoff: (id, action) => api.post('/transactions/' + id + '/' + action),
};

export const chatAPI = {
  list: () => api.get('/chats'),
  request: data => api.post('/chats', data),
  history: (id, before) => api.get('/chats/' + id, { params: { before } }),
  post: (id, action, data = {}) => api.post('/chats/' + id + '/' + action, data),
};

export const reviewAPI = {
  create: (data) => api.post('/reviews', data),
  getByUser: (userId) => api.get(`/reviews/${userId}`),
};

export const adminAPI = {
  reports: closed => api.get('/admin/reports', { params: { closed } }),
  resolve: (row, resolution) => api.patch('/admin/reports/' + row.kind + '/' + row._id, { resolution }),
  getUsers: () => api.get('/admin/users'),
  getBooks: () => api.get('/admin/books'),
  getAnalytics: () => api.get('/admin/analytics'),
  suspendUser: (userId) => api.patch(`/admin/users/${userId}/suspend`),
};

export default api;
