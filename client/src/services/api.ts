import axios, { AxiosInstance, AxiosResponse } from 'axios';

// Create axios instance with base configuration
const api: AxiosInstance = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle common errors
api.interceptors.response.use(
  (response: AxiosResponse) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('auth_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: () => api.get('/auth/login'),
  demoLogin: (email: string, displayName: string) =>
    api.post('/auth/demo-login', { email, displayName }),
  logout: () => api.post('/auth/logout'),
  getProfile: () => api.get('/auth/profile'),
  refreshToken: (refreshToken: string) =>
    api.post('/auth/refresh', { refreshToken }),
};

// Messages API
export const messagesAPI = {
  getRoomMessages: (roomId: string, page = 1, limit = 50) =>
    api.get(`/messages/room/${roomId}?page=${page}&limit=${limit}`),
  sendMessage: (roomId: string, content: string, messageType = 'text') =>
    api.post('/messages', { roomId, content, messageType }),
  updateMessage: (messageId: string, content: string) =>
    api.put(`/messages/${messageId}`, { content }),
  deleteMessage: (messageId: string) =>
    api.delete(`/messages/${messageId}`),
  getMessage: (messageId: string) =>
    api.get(`/messages/${messageId}`),
};

// Files API
export const filesAPI = {
  uploadFiles: (roomId: string, files: FileList) => {
    const formData = new FormData();
    formData.append('roomId', roomId);
    
    Array.from(files).forEach((file) => {
      formData.append('files', file);
    });

    return api.post('/files/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  downloadFile: (fileId: string) =>
    api.get(`/files/download/${fileId}`, {
      responseType: 'blob',
    }),
  getRoomFiles: (roomId: string, page = 1, limit = 20) =>
    api.get(`/files/room/${roomId}?page=${page}&limit=${limit}`),
  deleteFile: (fileId: string) =>
    api.delete(`/files/${fileId}`),
  getFileInfo: (fileId: string) =>
    api.get(`/files/${fileId}/info`),
};

// Rooms API (if you implement room management endpoints)
export const roomsAPI = {
  getRooms: () => api.get('/rooms'),
  createRoom: (name: string, description?: string) =>
    api.post('/rooms', { name, description }),
  getRoom: (roomId: string) => api.get(`/rooms/${roomId}`),
  updateRoom: (roomId: string, name: string, description?: string) =>
    api.put(`/rooms/${roomId}`, { name, description }),
  deleteRoom: (roomId: string) => api.delete(`/rooms/${roomId}`),
  joinRoom: (roomId: string) => api.post(`/rooms/${roomId}/join`),
  leaveRoom: (roomId: string) => api.post(`/rooms/${roomId}/leave`),
  getRoomMembers: (roomId: string) => api.get(`/rooms/${roomId}/members`),
};

export default api;
