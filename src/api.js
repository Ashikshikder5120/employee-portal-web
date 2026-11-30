import axios from 'axios';

const api = axios.create({
  baseURL: 'https://localhost:7128/api',
});

// প্রতিটি রিকোয়েস্টের সাথে অটোমেটিক JWT Token পাঠাবে
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;