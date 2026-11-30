import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
});

// প্রতিটি রিকোয়েস্টের সাথে অটোমেটিক JWT Token পাঠাবে
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// টোকেনের মেয়াদ শেষ হলে (401) অটোমেটিক লগইন পেজে পাঠাবে
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/Auth/login')) {
      localStorage.removeItem('token');
      localStorage.removeItem('role');
      localStorage.removeItem('username');
      alert('Session expired. Please log in again.');
      window.location.reload();
    }
    return Promise.reject(error);
  }
);

export default api;