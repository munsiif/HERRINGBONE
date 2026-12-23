
import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL;

const axiosInstance = axios.create({
    baseURL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Prevent multiple simultaneous refresh requests
let refreshPromise = null;

// Clear session and redirect
const clearSession = () => {
    sessionStorage.removeItem('access_token');
    sessionStorage.removeItem('refresh_token');

    if (window.location.pathname !== '/admin/login') {
        window.location.replace('/admin/login');
    }
};

// REQUEST INTERCEPTOR
axiosInstance.interceptors.request.use(
    (config) => {
        const token = sessionStorage.getItem('access_token');

        config.headers = config.headers || {};

        // Don't overwrite an explicitly supplied token
        if (token && !config.headers.Authorization) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        return config;
    },
    (error) => Promise.reject(error)
);

// RESPONSE INTERCEPTOR
axiosInstance.interceptors.response.use(
    (response) => response,

    async (error) => {
        const originalRequest = error.config;

        if (!originalRequest || error.response?.status !== 401) {
            return Promise.reject(error);
        }

        // Don't refresh login or refresh requests
        if (
            originalRequest.url?.includes('/auth/login/') ||
            originalRequest.url?.includes('/auth/token/refresh/')
        ) {
            return Promise.reject(error);
        }

        // Prevent infinite retry loops
        if (originalRequest._retry) {
            clearSession();
            return Promise.reject(error);
        }

        const refreshToken = sessionStorage.getItem('refresh_token');

        if (!refreshToken || !originalRequest.headers?.Authorization) {
            clearSession();
            return Promise.reject(error);
        }

        originalRequest._retry = true;

        try {
            // Reuse an existing refresh request if one is running
            if (!refreshPromise) {
                refreshPromise = axios.post(
                    `${baseURL.replace(/\/$/, '')}/auth/token/refresh/`,
                    {
                        refresh: refreshToken,
                    }
                )
                .then((response) => {
                    const newAccessToken = response.data.access;

                    sessionStorage.setItem(
                        'access_token',
                        newAccessToken
                    );

                    // Handle refresh token rotation if enabled
                    if (response.data.refresh) {
                        sessionStorage.setItem(
                            'refresh_token',
                            response.data.refresh
                        );
                    }

                    return newAccessToken;
                })
                .finally(() => {
                    refreshPromise = null;
                });
            }

            const newAccessToken = await refreshPromise;

            originalRequest.headers.Authorization =
                `Bearer ${newAccessToken}`;

            return axiosInstance(originalRequest);

        } catch (refreshError) {
            clearSession();
            return Promise.reject(refreshError);
        }
    }
);

export default axiosInstance;
