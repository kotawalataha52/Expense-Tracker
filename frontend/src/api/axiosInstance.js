import axios from "axios";

let inMemoryAccessToken = null;
let onTokenRefreshed = null;
let onAuthFailure = null;

export function setAccessToken(token) {
    inMemoryAccessToken = token || null;
}

export function getAccessToken() {
    return inMemoryAccessToken;
}

export function registerAuthCallbacks({ onRefresh, onFailure }) {
    onTokenRefreshed = onRefresh;
    onAuthFailure = onFailure;
}

const API = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000/api/v1",
    withCredentials: true,
    headers: {
        "Content-Type": "application/json",
    },
});

API.interceptors.request.use(
    (config) => {
        if (inMemoryAccessToken) {
            config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

let isRefreshing = false;
let failedQueue = [];

function processQueue(error, token = null) {
    failedQueue.forEach(({ resolve, reject }) => {
        if (error) reject(error);
        else resolve(token);
    });
    failedQueue = [];
}

const AUTH_SKIP_PATHS = [
    "/auth/login",
    "/auth/register",
    "/auth/refresh",
    "/auth/logout",
    "/users/login",
    "/users/register",
    "/users/refresh",
    "/users/logout",
];

API.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;
        const status = error.response?.status;
        const url = originalRequest?.url || "";

        const shouldSkip = AUTH_SKIP_PATHS.some((path) => url.includes(path));

        if (status === 401 && originalRequest && !originalRequest._retry && !shouldSkip) {
            if (isRefreshing) {
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                }).then((newToken) => {
                    originalRequest.headers.Authorization = `Bearer ${newToken}`;
                    return API(originalRequest);
                });
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                const refreshRes = await API.post("/auth/refresh");
                const { user, accessToken } = refreshRes.data.data;
                setAccessToken(accessToken);
                if (onTokenRefreshed) onTokenRefreshed(user, accessToken);
                processQueue(null, accessToken);

                originalRequest.headers.Authorization = `Bearer ${accessToken}`;
                return API(originalRequest);
            } catch (refreshErr) {
                setAccessToken(null);
                processQueue(refreshErr, null);
                if (onAuthFailure) onAuthFailure();
                return Promise.reject(refreshErr);
            } finally {
                isRefreshing = false;
            }
        }

        return Promise.reject(error);
    }
);

export default API;
