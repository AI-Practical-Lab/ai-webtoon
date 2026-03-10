import axios from 'axios';

const api = axios.create({
  baseURL: '/api/v1',
  timeout: 600000, // 10 minutes (consistent with Nginx proxy_read_timeout)
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Flag to prevent multiple refresh requests
let isRefreshing = false;
// Queue to store requests while refreshing
let failedQueue: any[] = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

function handleLogout() {
  const token = sessionStorage.getItem('token');
  if (token) {
    // 调用后端的logout接口，记录登出日志
    api.post('/auth/logout').catch(error => {
      console.error('Logout failed:', error);
    }).finally(() => {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('refresh_token');
      sessionStorage.removeItem('user');
      
      alert('登录已过期，请重新登录');
      
      if (window.location.pathname !== '/') {
        window.location.href = '/';
      } else {
        window.location.reload();
      }
    });
  }
}

api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config;

    if (error.response && error.response.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise(function(resolve, reject) {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers['Authorization'] = 'Bearer ' + token;
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = sessionStorage.getItem('refresh_token');

      if (!refreshToken) {
        processQueue(new Error('No refresh token'), null);
        isRefreshing = false;
        handleLogout();
        return Promise.reject(error);
      }

      try {
        // Use fetch to bypass axios interceptors for the refresh call
        const url = new URL('/api/v1/auth/refresh', window.location.origin);
        url.searchParams.append('refresh_token', refreshToken);
        
        const response = await fetch(url.toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        if (response.ok) {
           const data = await response.json();
           sessionStorage.setItem('token', data.access_token);
           if (data.refresh_token) {
               sessionStorage.setItem('refresh_token', data.refresh_token);
           }
           
           api.defaults.headers.common['Authorization'] = 'Bearer ' + data.access_token;
           processQueue(null, data.access_token);
           isRefreshing = false;
           
           originalRequest.headers['Authorization'] = 'Bearer ' + data.access_token;
           // Retry the original request
           return api(originalRequest);
        } else {
            throw new Error('Refresh failed');
        }
      } catch (err) {
        processQueue(err, null);
        isRefreshing = false;
        handleLogout();
        return Promise.reject(err);
      }
    }

    // If it's a 401 but we've already retried, or other errors
    if (error.response && error.response.status === 401 && originalRequest._retry) {
       // If retry failed, it means refresh failed or new token is also invalid
       handleLogout();
    }

    return Promise.reject(error);
  }
);

export default api;
