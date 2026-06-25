import axios from "axios";
import { jwtDecode } from "jwt-decode";

const BASE_URL = "https://localhost:7171/api";

const api = axios.create({ baseURL: BASE_URL });

// ── Constants ────────────────────────────────────────────────────────────────
const INACTIVITY_LIMIT_MS = 60 * 60 * 1000; // 1 hour of inactivity → logout

// ── Inactivity tracking ──────────────────────────────────────────────────────
let lastActivityAt = Date.now();
const recordActivity = () => { lastActivityAt = Date.now(); };
const isInactive = () => Date.now() - lastActivityAt > INACTIVITY_LIMIT_MS;

// ── Public pages that don't need a token ─────────────────────────────────────
const PUBLIC_PATHS = ["/", "/register", "/verify-email"];

const isPublicPage = () =>
  PUBLIC_PATHS.some(p => window.location.pathname === p) ||
  window.location.pathname.startsWith("/verify-email");

// ── Token helpers ─────────────────────────────────────────────────────────────
export const isTokenExpired = (token) => {
  if (!token) return true;
  try {
    const { exp } = jwtDecode(token);
    return Date.now() >= exp * 1000;
  } catch {
    return true;
  }
};

// ── Force logout ──────────────────────────────────────────────────────────────
export const forceLogout = (reason = "session_expired") => {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("user");
  sessionStorage.setItem("logout_reason", reason);
  // Only redirect if we're not already on the login/public page
  if (!isPublicPage()) {
    window.location.href = "/";
  }
};

// ── Request interceptor ───────────────────────────────────────────────────────
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("accessToken");

    // Public pages and unauthenticated routes don't need a token
    // (login, register — no Authorization header needed)
    if (!token) {
      // If we're on a protected page without a token, redirect to login
      if (!isPublicPage()) {
        forceLogout("session_expired");
        return Promise.reject(new axios.Cancel("No token"));
      }
      // On public pages just let the request through without Authorization
      return config;
    }

    // Token exists but is expired
    if (isTokenExpired(token)) {
      forceLogout("session_expired");
      return Promise.reject(new axios.Cancel("Token expired"));
    }

    // Inactivity check — idle > 1 hour
    if (isInactive()) {
      forceLogout("inactivity");
      return Promise.reject(new axios.Cancel("Inactive session"));
    }

    recordActivity();
    config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

// ── Response interceptor ──────────────────────────────────────────────────────
api.interceptors.response.use(
  (response) => {
    recordActivity();
    return response;
  },
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);

    // 401 — token was rejected by the server
    if (error.response?.status === 401) {
      forceLogout("session_expired");
    }

    return Promise.reject(error);
  }
);

export default api;
