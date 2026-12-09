// "My Matches": people who teach what I want AND want what I teach (GET /api/matches).
import { api } from "./js/api.js";
import { startSession, getLanguage, saveLanguage, applyLanguage, handleSessionError } from "./js/session.js";
import { openSwapDialog } from "./js/dialogs.js";
import { el, avatar, stars, renderPager, labels, showToast } from "./js/ui.js";

const $ = (id) => document.getElementById(id);

const PAGE_SIZE = 12;

let language = getLanguage();
let lastResult = null;

const texts = {
  en: {
    theyTeachMe: "They can teach you",
    iTeachThem: "You can teach them",
    score: (n) => `${n} shared skill${n === 1 ? "" : "s"}`,
    total: (n) => (n === 1 ? "1 person matches you" : `${n} people match you`),
    noRatings: "No ratings yet",
    viewProfile: "View profile",
    request: "🤝 Request swap",
    error: "Unable to load matches."
  },
  ar: {
    theyTeachMe: "يمكنه تعليمك",
    iTeachThem: "يمكنك تعليمه",
    score: (n) => (n === 1 ? "مهارة مشتركة واحدة" : n === 2 ? "مهارتان مشتركتان" : n <= 10 ? `${n} مهارات مشتركة` : `${n} مهارة مشتركة`),
    total: (n) => (n === 1 ? "شخص واحد يطابقك" : n === 2 ? "شخصان يطابقانك" : n <= 10 ? `${n} أشخاص يطابقونك` : `${n} شخصاً يطابقونك`),
    noRatings: "لا توجد تقييمات بعد",
    viewProfile: "عرض الملف",
    request: "🤝 طلب تبادل",
    error: "تعذّر تحميل التطابقات."
  }
};

const tx = () => texts[language];

function setLanguage(value) {
  language = value;
  saveLanguage(value);
  applyLanguage(value);
  if (lastResult) render(lastResult);
}

$("languageSelect").addEventListener("change", (event) => setLanguage(event.target.value));

// A list of skill chips with a small title above it.
function chipList(title, skills, className) {
  const box = el("div", "skill-chips");
  box.appendChild(el("span", "skill-chips-label", title));

  skills.forEach((skill) => {
    const text = skill.level ? `${skill.name} · ${labels[language][skill.level] || skill.level}` : skill.name;
    box.appendChild(el("span", `chip ${className}`, text));
  });

  return box;
}

function createMatchCard(match) {
  const t = tx();
  const card = el("article", "person-card");

  // Top: avatar, name, city, mode, rating, score
  const top = el("div", "person-card-top");
  const info = el("div");
  const name = el("h3");
  const link = el("a", null, match.name);
  link.href = `user.html?id=${encodeURIComponent(match.id)}`;
  name.appendChild(link);

  const meta = [match.city, labels[language][match.learningMode]].filter(Boolean).join(" · ");
  info.append(name, el("p", "person-meta", meta));

  const rating = el("p", "person-meta");
  if (match.ratingCount > 0) {
    rating.append(el("span", "rating-stars", stars(match.ratingAvg)), ` ${Number(match.ratingAvg).toFixed(1)} (${match.ratingCount})`);
  } else {
    rating.textContent = t.noRatings;
  }
  info.appendChild(rating);

  top.append(avatar(match), info, el("span", "score-pill", t.score(match.score)));

  // The two directions of the swap
  const theyTeach = chipList(t.theyTeachMe, match.theyTeachMe || [], "teal");
  const iTeach = chipList(t.iTeachThem, match.iTeachThem || [], "");

  // Buttons
  const actions = el("div", "card-actions");
  const profile = el("a", "shared-button-secondary", t.viewProfile);
  profile.href = `user.html?id=${encodeURIComponent(match.id)}`;

  const request = el("button", "shared-button-primary", t.request);
  request.type = "button";
  request.addEventListener("click", () =>
    openSwapDialog({
      receiver: { id: match.id, name: match.name },
      theirOffers: match.theyTeachMe || [],
      requestedSkillId: match.theyTeachMe?.[0]?.skillId,
      offeredSkillId: match.iTeachThem?.[0]?.skillId
    })
  );

  actions.append(profile, request);
  card.append(top, theyTeach, iTeach, actions);
  return card;
}

function render(result) {
  const container = $("matchesContainer");
  const matches = result.data || [];

  container.replaceChildren();
  $("matchesEmpty").hidden = matches.length > 0;
  $("matchesTotal").textContent = matches.length ? tx().total(result.meta?.total ?? matches.length) : "";

  matches.forEach((match) => container.appendChild(createMatchCard(match)));
  renderPager($("pager"), result.meta, loadMatches, language);
}

async function loadMatches(page = 1) {
  try {
    lastResult = await api(`/matches?page=${page}&limit=${PAGE_SIZE}`);
    render(lastResult);
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (error) {
    if (!handleSessionError(error)) {
      $("matchesContainer").replaceChildren();
      showToast(error.message || tx().error);
    }
  }
}

async function initializePage() {
  setLanguage(language);

  const user = await startSession();
  if (!user) return;

  await loadMatches(1);
}

initializePage();
