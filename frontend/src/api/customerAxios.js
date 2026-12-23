import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL;

const getStoredToken = (key) =>
    localStorage.getItem(key) || sessionStorage.getItem(key);

export const setCustomerTokens = (access, refresh, remember = false) => {
    localStorage.removeItem('customer_access_token');
    localStorage.removeItem('customer_refresh_token');
    sessionStorage.removeItem('customer_access_token');
    sessionStorage.removeItem('customer_refresh_token');

    const storage = remember ? localStorage : sessionStorage;
    storage.setItem('customer_access_token', access);
    if (refresh) {
        storage.setItem('customer_refresh_token', refresh);
    }
};

export const clearCustomerTokens = () => {
    localStorage.removeItem('customer_access_token');
    localStorage.removeItem('customer_refresh_token');
    sessionStorage.removeItem('customer_access_token');
    sessionStorage.removeItem('customer_refresh_token');
};

const customerAxios = axios.create({
    baseURL,
    headers: {
        'Content-Type': 'application/json',
    },
});

let refreshPromise = null;

customerAxios.interceptors.request.use(
    (config) => {
        const token = getStoredToken('customer_access_token');
        config.headers = config.headers || {};

        if (token && !config.headers.Authorization) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        return config;
    },
    (error) => Promise.reject(error)
);

customerAxios.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;

        if (!originalRequest || error.response?.status !== 401) {
            return Promise.reject(error);
        }

        if (
            originalRequest.url?.includes('/auth/user/login/') ||
            originalRequest.url?.includes('/auth/token/refresh/')
        ) {
            return Promise.reject(error);
        }

        if (originalRequest._retry) {
            clearCustomerTokens();
            if (window.location.pathname !== '/login') {
                window.location.replace('/login');
            }
            return Promise.reject(error);
        }

        const refreshToken = getStoredToken('customer_refresh_token');

        if (!refreshToken || !originalRequest.headers?.Authorization) {
            clearCustomerTokens();
            return Promise.reject(error);
        }

        originalRequest._retry = true;

        try {
            if (!refreshPromise) {
                refreshPromise = axios
                    .post(`${baseURL.replace(/\/$/, '')}/auth/token/refresh/`, {
                        refresh: refreshToken,
                    })
                    .then((res) => {
                        const newAccess = res.data.access;
                        const remember = Boolean(localStorage.getItem('customer_refresh_token'));
                        setCustomerTokens(
                            newAccess,
                            res.data.refresh || refreshToken,
                            remember
                        );
                        return newAccess;
                    })
                    .finally(() => {
                        refreshPromise = null;
                    });
            }

            const newAccess = await refreshPromise;
            originalRequest.headers.Authorization = `Bearer ${newAccess}`;
            return customerAxios(originalRequest);
        } catch (refreshError) {
            clearCustomerTokens();
            if (window.location.pathname !== '/login') {
                window.location.replace('/login');
            }
            return Promise.reject(refreshError);
        }
    }
);

export default customerAxios;
