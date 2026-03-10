import api from './api';
import { Token, User } from '../types';

export const login = async (username: string, password: string): Promise<Token> => {
  // Use URLSearchParams for application/x-www-form-urlencoded
  const params = new URLSearchParams();
  params.append('username', username);
  params.append('password', password);
  const response = await api.post('/auth/login', params, {
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  }) as Token;
  // Store tokens in sessionStorage
  sessionStorage.setItem('token', response.access_token);
  sessionStorage.setItem('refresh_token', response.refresh_token);
  return response;
};

export const register = async (username: string, password: string): Promise<any> => {
  return api.post('/auth/register', { username, password });
};

export const fetchCurrentUser = async (): Promise<User> => {
  return api.get('/auth/me');
};

export const logout = async () => {
  try {
    await api.post('/auth/logout');
  } catch (error) {
    console.error('Logout failed:', error);
  } finally {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('refresh_token');
  }
};

export const refreshToken = async (): Promise<Token> => {
  const refresh_token = sessionStorage.getItem('refresh_token');
  if (!refresh_token) {
    throw new Error('No refresh token available');
  }

  const url = new URL('/api/v1/auth/refresh', window.location.origin);
  url.searchParams.append('refresh_token', refresh_token);
  
  const res = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
  });

  if (!res.ok) throw new Error('Refresh failed');
  const data = await res.json() as Token;
  // Store new tokens in sessionStorage
  sessionStorage.setItem('token', data.access_token);
  sessionStorage.setItem('refresh_token', data.refresh_token);
  return data;
};

export const isAuthenticated = () => {
  return !!sessionStorage.getItem('token');
};
