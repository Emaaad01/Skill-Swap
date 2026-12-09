
import { api, ApiError } from "./js/api.js";
import { startSession, getLanguage, saveLanguage, applyLanguage, handleSessionError } from "./js/session.js";
import { avatar } from "./js/ui.js";

const $ = (id) => document.getElementById(id);

let currentLanguage = getLanguage();

const translations = {
  en: {
    loading: "Loading...",
    noMatches: "No matches available yet.",
    noRequests: "No recent requests yet.",
    teach: "Can teach",
    learn: "Wants to learn",
    pending: "Pending",
    accepted: "Accepted",
    rejected: "Rejected",
    cancelled: "Cancelled",
    completed: "Completed",
    viewProfile: "View profile",
    error: "Something went wrong. Please try again.",
    server: "Unable to connect to the server."
  },
  ar: {
    loading: "جاري التحميل...",
    noMatches: "لا توجد تطابقات متاحة حاليًا.",
    noRequests: "لا توجد طلبات حديثة حتى الآن.",
    teach: "يمكنه تعليم",
    learn: "يرغب بتعلم",
    pending: "قيد الانتظار",
    accepted: "مقبول",
    rejected: "مرفوض",
    cancelled: "ملغي",
    completed: "مكتمل",
    viewProfile: "عرض الملف الشخصي",
    error: "حدث خطأ. حاول مرة أخرى.",
    server: "تعذر الاتصال بالخادم."
  }
};

function t(key) {
  return translations[currentLanguage][key] || key;
}

function getList(result) {
  return Array.isArray(result?.data) ? result.data : [];
}

// Lists are paginated: the real count is meta.total, not the length of one page.
function getTotal(result) {
  return result?.meta?.total ?? getList(result).length;
}

function showError(message) {
  let toast = $("dashboardToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "dashboardToast";
    toast.className = "dashboard-toast";
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => toast.classList.remove("show"), 3500);
}

function handleError(error) {
  if (handleSessionError(error)) return;

  showError(
    error.status === 503 ? t("server") : t("error")
  );
}

function setLanguage(language) {
  currentLanguage = language;
  saveLanguage(language);
  applyLanguage(language);

  renderMatches(lastMatches);
  renderRecentRequests(lastRequests);
}

let lastMatches = [];
let lastRequests = [];

function setCount(id, count) {
  const element = $(id);
  if (element) element.textContent = Number(count) || 0;
}

function renderMatches(matches) {
  const container = $("matchesContainer");
  const empty = $("matchesEmpty");

  if (!container || !empty) return;

  container.replaceChildren();

  if (!matches.length) {
    empty.hidden = false;
    return;
  }

  empty.hidden = true;

  matches.forEach((match) => {
    const card = document.createElement("article");
    card.className = "match-item";

    const name = document.createElement("h3");
    name.className = "match-name";
    const nameText = document.createElement("span");
    nameText.textContent = match.name || "User";
    name.append(avatar(match, "shared-avatar shared-avatar-small"), nameText);

    const city = document.createElement("p");
    city.className = "match-city";
    city.textContent = match.city || "";

    const skills = document.createElement("div");
    skills.className = "match-skills";

    const teaches = document.createElement("p");
    teaches.textContent =
      `${t("teach")}: ${(match.theyTeachMe || [])
        .map((skill) => skill.name)
        .filter(Boolean)
        .join(", ") || "—"}`;

    const learns = document.createElement("p");
    learns.textContent =
      `${t("learn")}: ${(match.iTeachThem || [])
        .map((skill) => skill.name)
        .filter(Boolean)
        .join(", ") || "—"}`;

    skills.append(teaches, learns);

    const link = document.createElement("a");
    link.href = `user.html?id=${encodeURIComponent(match.id)}`;
    link.className = "match-link";
    link.textContent = t("viewProfile");

    card.append(name, city, skills, link);
    container.appendChild(card);
  });
}

function renderRecentRequests(requests) {
  const container = $("recentRequestsContainer");
  const empty = $("recentRequestsEmpty");

  if (!container || !empty) return;

  container.replaceChildren();

  if (!requests.length) {
    empty.hidden = false;
    return;
  }

  empty.hidden = true;

  requests.slice(0, 4).forEach((request) => {
    const card = document.createElement("article");
    card.className = "recent-request-item";

    const person = document.createElement("strong");
    const otherPerson =
      request.myRole === "receiver"
        ? request.sender
        : request.receiver;

    person.textContent = otherPerson?.name || "User";

    const details = document.createElement("p");
    details.textContent =
      `${request.offeredSkill?.name || "—"} ⇄ ${
        request.requestedSkill?.name || "—"
      }`;

    const status = document.createElement("span");
    status.className =
      `request-status status-${request.status || "pending"}`;
    status.textContent = t(request.status || "pending");

    card.append(person, details, status);
    container.appendChild(card);
  });
}

async function loadDashboard() {
  try {
    const results = await Promise.allSettled([
      api("/me"),
      api("/me/skills"),
      api("/matches?page=1&limit=3"),
      api("/swaps?box=incoming&status=pending&page=1&limit=1"),
      api("/swaps?box=all&status=completed&page=1&limit=1"),
      api("/swaps?box=all&page=1&limit=4")
    ]);

    const [meResult, skillsResult, matchesResult,
      incomingResult, completedResult, recentResult] = results;

    if (meResult.status === "rejected") {
      throw meResult.reason;
    }

    const user = meResult.value?.data;
    if (!user) throw new Error("User data is unavailable");

    const name = user.name || "User";


    const avatar = $("headerAvatar"); // only on older layouts
    if (!avatar) {
      // nothing to fill: the shared header shows the menu
    } else if (user.avatarUrl) {
      avatar.textContent = "";
      avatar.style.backgroundImage = `url("${user.avatarUrl}")`;
      avatar.style.backgroundSize = "cover";
      avatar.style.backgroundPosition = "center";
    } else {
      avatar.textContent = name.charAt(0).toUpperCase();
    }

    if (skillsResult.status === "fulfilled") {
      const skills = skillsResult.value?.data || {};
      setCount("offeredCount", skills.offers?.length);
      setCount("wantedCount", skills.wants?.length);
    }

    if (matchesResult.status === "fulfilled") {
      lastMatches = getList(matchesResult.value);
      renderMatches(lastMatches);
    } else {
      $("matchesContainer").replaceChildren();
      $("matchesEmpty").hidden = false;
    }

    if (incomingResult.status === "fulfilled") {
      setCount("incomingCount", getTotal(incomingResult.value));
    }

    if (completedResult.status === "fulfilled") {
      setCount("completedCount", getTotal(completedResult.value));
    }

    if (recentResult.status === "fulfilled") {
      lastRequests = getList(recentResult.value);
      renderRecentRequests(lastRequests);
    } else {
      $("recentRequestsContainer").replaceChildren();
      $("recentRequestsEmpty").hidden = false;
    }

    results.forEach((result) => {
      if (result.status === "rejected") {
        handleError(result.reason);
      }
    });

  } catch (error) {
    handleError(error);
  }
}

$("languageSelect")?.addEventListener("change", (event) => {
  setLanguage(event.target.value);
});

async function initializePage() {
  setLanguage(currentLanguage);

  const user = await startSession();
  if (!user) return;

  await loadDashboard();
}

initializePage();
