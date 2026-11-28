import { create } from "zustand";
import axios from "axios";

const rawApiUrl = (import.meta.env.API_URL || "").trim().replace(/\/+$/, "");
const defaultApiUrl = import.meta.env.PROD
  ? "https://t2t-solona.onrender.com/api"
  : "http://localhost:5000/api";
const apiBaseUrl = rawApiUrl
  ? rawApiUrl.endsWith("/api")
    ? rawApiUrl
    : `${rawApiUrl}/api`
  : defaultApiUrl;

export const api = axios.create({
  baseURL: apiBaseUrl,
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
  timeout: 60000,
});

function extractErrorMessage(err, fallback) {
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === "ECONNABORTED" || /timeout/i.test(err?.message || "")) {
    return "Server timed out or is waking up. Please try again in a few seconds.";
  }
  if (!err?.response) {
    return `Cannot reach backend server (${apiBaseUrl}). Wait 30s if Render is waking up and retry.`;
  }
  return `${fallback} (HTTP ${err.response.status})`;
}

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("user"));
  } catch {
    return null;
  }
}

// Automatically attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    // Remove any accidental quotes from the token string
    const cleanToken = token.replace(/['"]+/g, "");
    config.headers.Authorization = `Bearer ${cleanToken}`;
  }
  return config;
});

export const useAuthStore = create((set) => ({
  user: readStoredUser(),
  isAuthenticated: !!localStorage.getItem("token"),
  isLoading: false,
  error: null,
  needsVerification: false,
  pendingEmail: readStoredUser()?.isVerified === false ? readStoredUser()?.email || null : null,
  message: null,
  isCheckingAuth: false,

  clearError: () => set({ error: null, needsVerification: false }),
  clearMessage: () => set({ message: null }),
  warmupServer: () => {
    api.get("/health", { timeout: 45000 }).catch(() => {});
  },

  // ---------------- 1. AUTHENTICATION ACTIONS ----------------

  signup: async (email, password, name) => {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanName = String(name || "").trim();
    set({ isLoading: true, error: null, needsVerification: false });
    try {
      const res = await api.post("/auth/signup", { email: cleanEmail, password, name: cleanName });
      localStorage.removeItem("token");
      localStorage.setItem("user", JSON.stringify(res.data.user));
      set({
        user: res.data.user,
        pendingEmail: res.data.user?.email || cleanEmail,
        isAuthenticated: false,
        isLoading: false,
      });
      return res.data;
    } catch (err) {
      set({ error: extractErrorMessage(err, "Signup failed"), isLoading: false });
      throw err;
    }
  },

  login: async (email, password) => {
    const cleanEmail = String(email || "").trim().toLowerCase();
    set({ isLoading: true, error: null, needsVerification: false });
    try {
      const res = await api.post("/auth/login", { email: cleanEmail, password });
      if (res.data.token) localStorage.setItem("token", res.data.token);
      localStorage.setItem("user", JSON.stringify(res.data.user));
      set({
        user: res.data.user,
        pendingEmail: null,
        isAuthenticated: true,
        isLoading: false,
      });
      return res.data;
    } catch (err) {
      const needsVerification = Boolean(err?.response?.data?.needsVerification);
      set({
        error: extractErrorMessage(err, "Login failed"),
        needsVerification,
        pendingEmail: needsVerification ? err?.response?.data?.email || cleanEmail : null,
        isLoading: false,
      });
      throw err;
    }
  },

  verifyEmail: async (code) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post("/auth/verify-email", { code: String(code || "").trim() });
      if (res.data.token) localStorage.setItem("token", res.data.token);
      const updatedUser = { ...res.data.user, isVerified: true };
      localStorage.setItem("user", JSON.stringify(updatedUser));
      set({
        user: updatedUser,
        pendingEmail: null,
        needsVerification: false,
        isAuthenticated: Boolean(res.data.token || localStorage.getItem("token")),
        isLoading: false,
        message: "Email verified!",
      });
      return res.data;
    } catch (err) {
      set({ error: extractErrorMessage(err, "Verification failed"), isLoading: false });
      throw err;
    }
  },

  resendVerification: async (email) => {
    const cleanEmail = String(email || "").trim().toLowerCase();
    set({ isLoading: true, error: null });
    try {
      const res = await api.post("/auth/resend-verification", { email: cleanEmail });
      set({ isLoading: false, message: res.data.message });
      return res.data;
    } catch (err) {
      const msg = extractErrorMessage(err, "Could not resend code");
      set({ error: msg, isLoading: false });
      throw new Error(msg);
    }
  },

  checkAuth: async () => {
    set({ isCheckingAuth: true });
    const token = localStorage.getItem("token");
    if (!token) {
      const storedUser = readStoredUser();
      const pendingUser = storedUser && storedUser.isVerified === false ? storedUser : null;
      set({
        isAuthenticated: false,
        isCheckingAuth: false,
        user: pendingUser,
        pendingEmail: pendingUser?.email || null,
      });
      return;
    }
    try {
      const res = await api.get("/auth/check-auth");
      localStorage.setItem("user", JSON.stringify(res.data.user));
      set({ user: res.data.user, isAuthenticated: true, isCheckingAuth: false });
    } catch (err) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      set({ isAuthenticated: false, isCheckingAuth: false, user: null, pendingEmail: null });
    }
  },

  logout: async () => {
    try { await api.post("/auth/logout"); } catch (e) {}
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    set({ user: null, pendingEmail: null, needsVerification: false, isAuthenticated: false });
  },

  forgotPassword: async (email) => {
    const cleanEmail = String(email || "").trim().toLowerCase();
    set({ isLoading: true, error: null });
    try {
      const res = await api.post("/auth/forgot-password", { email: cleanEmail });
      set({ message: res.data.message, isLoading: false });
      return res.data;
    } catch (err) {
      set({ error: extractErrorMessage(err, "Reset Error"), isLoading: false });
      throw err;
    }
  },

  resetPassword: async (token, password) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post(`/auth/reset-password/${token}`, { password });
      set({ message: res.data.message, isLoading: false });
      return res.data;
    } catch (err) {
      set({ error: extractErrorMessage(err, "Update Error"), isLoading: false });
      throw err;
    }
  },

  // ---------------- 2. T2T TOKEN ECONOMY ----------------

  setUserWallet: (walletAddress, walletVerifiedAt) => {
    set((state) => {
      if (!state.user) return {};
      const updatedUser = {
        ...state.user,
        walletAddress: walletAddress || null,
        walletVerifiedAt: walletVerifiedAt || null,
      };
      localStorage.setItem("user", JSON.stringify(updatedUser));
      return { user: updatedUser };
    });
  },

  // Convert collected points into T2T tokens (100 points = 1 T2T).
  // Real tokens are minted on Solana Devnet by the backend.
  convertPointsToTokens: async () => {
    set({ isLoading: true });
    try {
      const res = await api.post("/wallet/convert");
      set((state) => {
        const updatedUser = { ...state.user, points: res.data.newPoints, tokenBalance: res.data.newTokenBalance };
        localStorage.setItem("user", JSON.stringify(updatedUser));
        return { user: updatedUser, isLoading: false };
      });
      return res.data;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  // Keep a simple alias so old pages keep working
  convertPointsToBirr: async () => {
    return useAuthStore.getState().convertPointsToTokens();
  },

  // ---------------- 3. BOTTLE CODE REDEMPTION ----------------

  // Redeems a cap/body code and adds points to the user's balance
  claimCode: async (hash) => {
    set({ isLoading: true });
    try {
      const res = await api.post("/rewards/scan", { hash });
      set((state) => ({
        user: { ...state.user, points: state.user.points + res.data.pointsAdded },
        isLoading: false
      }));
      return res.data;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },
}));
