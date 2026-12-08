// Home page: language switch, categories, call-to-action links and the "Share your skills" form.
import { api } from "./js/api.js";
import { startSession, getLanguage, saveLanguage, applyLanguage } from "./js/session.js";
import { el } from "./js/ui.js";

const $ = (id) => document.getElementById(id);

let language = getLanguage();
let user = null;

const texts = {
  en: {
    fillBoth: "Please fill in both fields.",
    acceptRules: "You must agree to the platform rules.",
    loginFirst: "Create an account (or log in) first, then add your skills. Redirecting…",
    saving: "Saving your skills…",
    added: (n) => `${n} skill(s) added.`,
    pending: (names) => `Waiting for admin review: ${names}.`,
    duplicate: (names) => `Already in your list: ${names}.`,
    rejected: (name, reason) => `"${name}" was not accepted: ${reason}`,
    failed: (name, reason) => `"${name}": ${reason}`,
    seeProfile: "See them in your profile."
  },
  ar: {
    fillBoth: "يرجى تعبئة كلا الحقلين.",
    acceptRules: "يجب الموافقة على شروط المنصة.",
    loginFirst: "أنشئ حساباً (أو سجّل الدخول) أولاً ثم أضف مهاراتك. جارٍ التحويل…",
    saving: "جارٍ حفظ مهاراتك…",
    added: (n) => `تمت إضافة ${n} مهارة.`,
    pending: (names) => `بانتظار مراجعة الإدارة: ${names}.`,
    duplicate: (names) => `موجودة مسبقاً في قائمتك: ${names}.`,
    rejected: (name, reason) => `لم يتم قبول "${name}": ${reason}`,
    failed: (name, reason) => `"${name}": ${reason}`,
    seeProfile: "ستجدها في ملفك الشخصي."
  }
};

const tx = () => texts[language];

// ---------- Language ----------

function setLanguage(value) {
  language = value;
  saveLanguage(value);
  applyLanguage(value);

  document.querySelectorAll("[data-placeholder-en]").forEach((element) => {
    element.placeholder = element.getAttribute(`data-placeholder-${value}`);
  });
}

$("languageSelect").addEventListener("change", (event) => setLanguage(event.target.value));

// ---------- Logged-in visitors ----------

function showMemberLinks() {
  document.querySelectorAll("[data-guest-only]").forEach((link) => (link.hidden = true));
  document.querySelectorAll("[data-member-only]").forEach((link) => (link.hidden = false));

  // "Get Started" / "Join Us Now" go to the dashboard once logged in.
  document.querySelectorAll("[data-cta]").forEach((link) => (link.href = "dashboard.html"));
}

// ---------- Categories ----------

async function loadCategories() {
  const list = $("categoryList");

  try {
    const result = await api("/categories");

    (result.data || []).forEach((category) => {
      const chip = el("a", "chip", category.name);
      chip.href = `explore.html?categoryId=${encodeURIComponent(category.id)}`;
      list.appendChild(chip);
    });
  } catch {
    list.closest("section").hidden = true;
  }
}

// ---------- Share your skills ----------

// "Python, Guitar\nC++" → ["Python", "Guitar", "C++"] (at most 10, no duplicates)
function splitSkills(text) {
  const names = text.split(/[,،\n]/).map((name) => name.trim()).filter(Boolean);
  return [...new Set(names)].slice(0, 10);
}

$("skillsForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const t = tx();
  const message = $("formMessage");
  const offered = splitSkills($("offeredSkills").value);
  const wanted = splitSkills($("wantedSkills").value);

  if (!offered.length || !wanted.length) {
    message.textContent = t.fillBoth;
    return;
  }

  if (!$("terms").checked) {
    message.textContent = t.acceptRules;
    return;
  }

  if (!user) {
    message.textContent = t.loginFirst;
    setTimeout(() => (location.href = "auth.html?mode=signup&next=profile.html"), 1800);
    return;
  }

  message.textContent = t.saving;

  const level = $("offeredLevel").value;
  const requests = [
    ...offered.map((name) => ({ type: "offer", skillName: name, level })),
    ...wanted.map((name) => ({ type: "want", skillName: name }))
  ];

  // Each name goes through the same moderation as the profile page.
  const results = [];
  for (const body of requests) {
    try {
      const result = await api("/me/skills", { method: "POST", body });
      results.push({ name: body.skillName, status: result.data?.skill?.status });
    } catch (error) {
      results.push({ name: body.skillName, error });
    }
  }

  const lines = [];
  const added = results.filter((r) => r.status === "approved");
  const pending = results.filter((r) => r.status === "pending");
  const duplicates = results.filter((r) => r.error?.status === 409);

  if (added.length) lines.push(t.added(added.length));
  if (pending.length) lines.push(t.pending(pending.map((r) => r.name).join(", ")));
  if (duplicates.length) lines.push(t.duplicate(duplicates.map((r) => r.name).join(", ")));

  results
    .filter((r) => r.error && r.error.status !== 409)
    .forEach((r) => {
      const reason = r.error.details?.[0]?.message || r.error.message;
      lines.push(r.error.code === "SKILL_REJECTED" ? t.rejected(r.name, reason) : t.failed(r.name, reason));
    });

  if (added.length || pending.length) {
    lines.push(t.seeProfile);
    $("skillsForm").reset();
  }

  message.textContent = lines.join(" ");
});

// ---------- Start ----------

async function initializePage() {
  setLanguage(language);

  // The home page works for visitors too.
  user = await startSession({ required: false });
  if (user) showMemberLinks();

  await loadCategories();
}

initializePage();
