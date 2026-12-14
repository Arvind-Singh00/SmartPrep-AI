import axios from "axios";

const trimTrailingSlash = (value) => value?.replace(/\/$/, "");

const API_ORIGIN = trimTrailingSlash(import.meta.env.VITE_API_ORIGIN);
const API_BASE_URL = trimTrailingSlash(import.meta.env.VITE_API_BASE_URL);

const resolveApiBaseUrl = () => {
  const base = API_ORIGIN || API_BASE_URL;
  if (base) {
    return base.endsWith("/api") ? base : `${base}/api`;
  }

  if (import.meta.env.PROD) {
    console.warn(
      "SmartPrep-AI: VITE_API_BASE_URL is not configured. Production requests will fall back to /api and may fail if the backend is not mounted there.",
    );
  }

  return "/api";
};

const BASE_URL = resolveApiBaseUrl();

const axiosClient = axios.create({
  baseURL: BASE_URL,
  timeout: 60000, // 60 seconds (AI generation takes time)
  withCredentials: true, // send refreshToken cookie on every request
});

// Request interceptor — attach JWT
axiosClient.interceptors.request.use(
  (config) => {
    const token =
      localStorage.getItem("study_buddy_token") ||
      sessionStorage.getItem("study_buddy_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Track whether a token refresh is in-flight to avoid loops
let isRefreshing = false;
let pendingRequests = [];

const processQueue = (error, token = null) => {
  pendingRequests.forEach((prom) => {
    if (error) prom.reject(error);
    else prom.resolve(token);
  });
  pendingRequests = [];
};

// Response interceptor — auto-refresh on 401
axiosClient.interceptors.response.use(
  (response) => {
    if (typeof response.data === "string" && /^\s*</.test(response.data)) {
      throw new Error("API_RETURNED_HTML");
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Only attempt refresh for 401 errors, and not for the refresh or login endpoints themselves
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/auth/refresh") &&
      !originalRequest.url?.includes("/auth/login") &&
      !originalRequest.url?.includes("/auth/register")
    ) {
      originalRequest._retry = true;
      if (isRefreshing) {
        // Queue this request until refresh completes
        return new Promise((resolve, reject) => {
          pendingRequests.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return axiosClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      isRefreshing = true;

      try {
        // Call refresh — uses the httpOnly refreshToken cookie automatically
        const res = await axiosClient.post("/auth/refresh", {}, { timeout: 15000 });
        const { accessToken } = res.data?.data || res.data;
        if (!accessToken) throw new Error("Missing refresh token response");

        // Persist the new access token
        if (localStorage.getItem("study_buddy_token")) {
          localStorage.setItem("study_buddy_token", accessToken);
        } else {
          sessionStorage.setItem("study_buddy_token", accessToken);
        }

        originalRequest.headers.Authorization = `Bearer ${accessToken}`;

        processQueue(null, accessToken);
        return axiosClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        if ([401, 403].includes(refreshError.response?.status)) {
          localStorage.removeItem("study_buddy_token");
          sessionStorage.removeItem("study_buddy_token");
          if (!window.location.pathname.includes("/login")) {
            window.location.href = "/login";
          }
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    console.error("API Error Response:", error.response?.data || error.message);
    return Promise.reject(error);
  },
);

export default axiosClient;
