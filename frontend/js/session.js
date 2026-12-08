// Shared by every page: the saved language, the logged-in user, the header links
// (Admin, Log out, the requests badge) and one Socket.IO connection for live notifications.
import { api } from "./api.js";
import { showToast } from "./ui.js";

const LANGUAGE_KEY = "skillSwapLanguage"; // only the UI language is stored, never a token

const texts = {
  en: {
    newRequest: (name) => `New swap request from ${name}`,
    accepted: (name) => `${name} accepted your swap request`,
    rejected: (name) => `${name} declined your swap request`,
    completed: "A swap was marked as completed",
    suspended: "Your account is suspended."
  },
  ar: {
    newRequest: (name) => `طلب تبادل جديد من ${name}`,
    accepted: (name) => `${name} قبل طلب التبادل`,
    rejected: (name) => `${name} رفض طلب التبادل`,
    completed: "تم إكمال عملية تبادل",
    suspended: "حسابك موقوف."
  }
};

let currentUser = null;
let socket = null;

// ---------- Language ----------

export function getLanguage() {
  return localStorage.getItem(LANGUAGE_KEY) === "ar" ? "ar" : "en";
}

export function saveLanguage(language) {
  localStorage.setItem(LANGUAGE_KEY, language);
}

/** Applies the language to <html> and to every element with data-en / data-ar. */
export function applyLanguage(language) {
  document.documentElement.lang = language;
  document.documentElement.dir = language === "ar" ? "rtl" : "ltr";

  document.querySelectorAll("[data-en][data-ar]").forEach((element) => {
    element.textContent = element.dataset[language] || element.dataset.en;
  });

  document.querySelectorAll("[data-en-placeholder][data-ar-placeholder]").forEach((element) => {
    element.placeholder = language === "ar"
      ? element.dataset.arPlaceholder
      : element.dataset.enPlaceholder;
  });

  const select = document.getElementById("languageSelect");
  if (select) select.value = language;
}

// ---------- Login state ----------

/** Sends the visitor to the login page and brings them back here afterwards. */
export function goToLogin() {
  const here = location.pathname.split("/").pop() + location.search;
  location.href = `auth.html?next=${encodeURIComponent(here || "dashboard.html")}`;
}

export async function logout() {
  try {
    await api("/auth/logout", { method: "POST" });
  } catch {
    // Even if the request fails, leave the page.
  }
  location.href = "auth.html";
}

/** Common reaction to errors every page can get. Returns true when it handled the error. */
export function handleSessionError(error) {
  if (error?.status === 401) {
    goToLogin();
    return true;
  }

  if (error?.code === "ACCOUNT_SUSPENDED") {
    alert(texts[getLanguage()].suspended);
    logout();
    return true;
  }

  return false;
}

export function getCurrentUser() {
  return currentUser;
}

/**
 * Call once when a page loads.
 * - required: true  → a visitor who is not logged in is sent to the login page (returns null).
 * - required: false → the page also works for visitors (returns null for them).
 * - adminOnly: true → a logged-in non-admin is sent to the dashboard.
 */
export async function startSession({ required = true, adminOnly = false } = {}) {
  setupLogoutLinks();

  try {
    const result = await api("/me");
    currentUser = result.data;
  } catch (error) {
    currentUser = null;

    if (error.status !== 401) handleSessionError(error);
    if (required) goToLogin();
    return null;
  }

  if (adminOnly && currentUser.role !== "admin") {
    location.href = "dashboard.html";
    return null;
  }

  // Links only for visitors ("Login / Register") or only for members ("Log out", "Dashboard"...).
  document.querySelectorAll("[data-guest-only]").forEach((link) => (link.hidden = true));
  document.querySelectorAll("[data-member-only]").forEach((link) => (link.hidden = false));

  // The Admin link exists on every page but is hidden for normal users.
  document.querySelectorAll("[data-admin-link]").forEach((link) => {
    link.hidden = currentUser.role !== "admin";
  });

  refreshRequestsBadge();
  connectSocket();

  return currentUser;
}

function setupLogoutLinks() {
  document.querySelectorAll("[data-logout]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      logout();
    });
  });
}

// ---------- Requests badge ----------

/** Shows how many incoming requests are waiting, next to every "Requests" link. */
export async function refreshRequestsBadge() {
  const badges = document.querySelectorAll("[data-requests-badge]");
  if (!badges.length) return;

  try {
    const result = await api("/swaps?box=incoming&status=pending&page=1&limit=1");
    const total = result.meta?.total || 0;

    badges.forEach((badge) => {
      badge.textContent = total;
      badge.hidden = total === 0;
    });
  } catch {
    // The badge is optional; ignore errors.
  }
}

// ---------- Live notifications (Socket.IO) ----------

/** The one socket of this page (null if the Socket.IO script is missing or nobody is logged in). */
export function getSocket() {
  return socket;
}

function connectSocket() {
  if (socket || typeof window.io !== "function") return;

  // Same origin: the login cookie is sent automatically.
  socket = window.io();

  socket.on("connect_error", (error) => {
    if (error?.data?.code === "ACCOUNT_SUSPENDED") handleSessionError({ code: "ACCOUNT_SUSPENDED" });
  });

  socket.on("swap:new", ({ swap }) => {
    showToast(texts[getLanguage()].newRequest(swap?.sender?.name || "?"));
    refreshRequestsBadge();
    window.dispatchEvent(new CustomEvent("skillswap:swap", { detail: swap }));
  });

  socket.on("swap:updated", ({ swap }) => {
    const t = texts[getLanguage()];
    const other = swap?.myRole === "sender" ? swap?.receiver : swap?.sender;

    if (swap?.status === "accepted" && swap.myRole === "sender") showToast(t.accepted(other?.name || "?"));
    if (swap?.status === "rejected" && swap.myRole === "sender") showToast(t.rejected(other?.name || "?"));
    if (swap?.status === "completed") showToast(t.completed);

    refreshRequestsBadge();
    window.dispatchEvent(new CustomEvent("skillswap:swap", { detail: swap }));
  });
}
