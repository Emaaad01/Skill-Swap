// Small UI helpers shared by several pages.

/** Shows a short message at the bottom of the screen for a few seconds. */
export function showToast(message) {
  let toast = document.getElementById("sharedToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "sharedToast";
    toast.className = "shared-toast";
    toast.setAttribute("role", "status");
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toast.hideTimer);
  toast.hideTimer = setTimeout(() => toast.classList.remove("show"), 3500);
}

/** Creates an element with a class and (safe) text in one line. */
export function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = text;
  return element;
}

/** "★★★★☆" for a rating average. */
export function stars(value) {
  const rounded = Math.round(Number(value) || 0);
  return "★".repeat(rounded) + "☆".repeat(5 - rounded);
}

/** An <img> avatar, or a circle with the first letter when the user has no photo. */
export function avatar(user, className = "shared-avatar") {
  if (user?.avatarUrl) {
    const img = el("img", className);
    img.src = user.avatarUrl;
    img.alt = user.name || "";
    return img;
  }

  return el("span", `${className} shared-avatar-letter`, (user?.name || "?").charAt(0).toUpperCase());
}

/** Reads ?name=value from the page address. */
export function queryParam(name) {
  return new URLSearchParams(location.search).get(name);
}

/**
 * Previous / Next buttons for a paginated list.
 * meta = { page, limit, total } from the API; onPage(page) loads that page.
 */
export function renderPager(container, meta, onPage, language = "en") {
  container.replaceChildren();
  if (!meta || meta.total <= meta.limit) return;

  const pages = Math.ceil(meta.total / meta.limit);

  const prev = el("button", "pager-button", language === "ar" ? "السابق" : "Previous");
  prev.type = "button";
  prev.disabled = meta.page <= 1;
  prev.addEventListener("click", () => onPage(meta.page - 1));

  const info = el("span", "pager-info", language === "ar"
    ? `صفحة ${meta.page} من ${pages}`
    : `Page ${meta.page} of ${pages}`);

  const next = el("button", "pager-button", language === "ar" ? "التالي" : "Next");
  next.type = "button";
  next.disabled = meta.page >= pages;
  next.addEventListener("click", () => onPage(meta.page + 1));

  container.append(prev, info, next);
}

/** Labels for the enum values the API sends. */
export const labels = {
  en: {
    online: "Online", in_person: "In person", both: "Online & in person",
    beginner: "Beginner", intermediate: "Intermediate", expert: "Expert"
  },
  ar: {
    online: "عن بُعد", in_person: "وجاهي", both: "عن بُعد ووجاهي",
    beginner: "مبتدئ", intermediate: "متوسط", expert: "متقدم"
  }
};
