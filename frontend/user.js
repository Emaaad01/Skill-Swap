// Public profile of another member: user.html?id=4
// GET /api/users/:id (no email, approved skills only) + GET /api/users/:id/ratings
import { api } from "./js/api.js";
import { startSession, getLanguage, saveLanguage, applyLanguage, handleSessionError } from "./js/session.js";
import { openSwapDialog, openReportDialog } from "./js/dialogs.js";
import { el, avatar, stars, labels, queryParam } from "./js/ui.js";

const $ = (id) => document.getElementById(id);

const userId = Number(queryParam("id"));
const RATINGS_PAGE = 5;

let language = getLanguage();
let me = null;
let profile = null;
let ratings = [];
let ratingsMeta = null;

const texts = {
  en: {
    request: "🤝 Request swap",
    report: "⚑ Report",
    editMine: "Edit my profile",
    noBio: "No bio yet.",
    since: (date) => `Member since ${date}`,
    noRatings: "No ratings yet",
    ratingsCount: (n) => `${n} rating${n === 1 ? "" : "s"}`,
    noOffers: "No skills to teach yet.",
    noWants: "Nothing listed yet.",
    noOffersToRequest: "This member has no approved skills to teach yet.",
    notFound: "This member was not found (or the account is suspended).",
    badId: "No member selected."
  },
  ar: {
    request: "🤝 طلب تبادل",
    report: "⚑ إبلاغ",
    editMine: "تعديل ملفي",
    noBio: "لا توجد نبذة بعد.",
    since: (date) => `عضو منذ ${date}`,
    noRatings: "لا توجد تقييمات بعد",
    ratingsCount: (n) => `${n} تقييم`,
    noOffers: "لا توجد مهارات للتعليم بعد.",
    noWants: "لا يوجد شيء بعد.",
    noOffersToRequest: "لا توجد لدى هذا العضو مهارات معتمدة للتعليم بعد.",
    notFound: "لم يتم العثور على هذا العضو (أو أن الحساب موقوف).",
    badId: "لم يتم اختيار عضو."
  }
};

const tx = () => texts[language];

function setLanguage(value) {
  language = value;
  saveLanguage(value);
  applyLanguage(value);

  if (profile) renderProfile();
  renderRatings();
}

$("languageSelect").addEventListener("change", (event) => setLanguage(event.target.value));

function showError(message) {
  $("profileHero").hidden = true;
  $("profileBody").hidden = true;
  $("profileError").hidden = false;
  $("profileError").textContent = message;
}

// ---------- Profile ----------

function renderProfile() {
  const t = tx();

  $("profileHero").hidden = false;
  $("profileBody").hidden = false;

  $("profileAvatar").replaceChildren(avatar(profile, "big-avatar"));
  $("profileName").textContent = profile.name;
  $("profileMeta").textContent = [profile.city, labels[language][profile.learningMode]].filter(Boolean).join(" · ");

  const rating = $("profileRating");
  rating.replaceChildren();
  if (profile.ratingCount > 0) {
    rating.append(
      el("span", "rating-stars", stars(profile.ratingAvg)),
      ` ${Number(profile.ratingAvg).toFixed(1)} · ${t.ratingsCount(profile.ratingCount)}`
    );
  } else {
    rating.textContent = t.noRatings;
  }

  $("profileBio").textContent = profile.bio || t.noBio;
  $("profileSince").textContent = t.since(new Date(profile.createdAt).toLocaleDateString(language === "ar" ? "ar-JO" : "en-US"));

  // Skills they teach (with level) and skills they want
  const offers = $("offersList");
  offers.replaceChildren();
  if (!profile.offers.length) offers.appendChild(el("p", "person-meta", t.noOffers));
  profile.offers.forEach((item) => {
    const row = el("div", "public-skill");
    row.append(
      el("strong", null, item.skill.name),
      el("span", "chip teal", labels[language][item.level] || item.level || "")
    );
    if (item.description) row.appendChild(el("p", "person-meta", item.description));
    offers.appendChild(row);
  });

  const wants = $("wantsList");
  wants.replaceChildren();
  if (!profile.wants.length) wants.appendChild(el("p", "person-meta", t.noWants));
  profile.wants.forEach((item) => wants.appendChild(el("span", "chip", item.skill.name)));

  // Buttons: my own profile → edit; someone else → request + report
  const actions = $("profileActions");
  actions.replaceChildren();

  if (me && me.id === profile.id) {
    const edit = el("a", "shared-button-secondary", t.editMine);
    edit.href = "profile.html";
    actions.appendChild(edit);
    return;
  }

  const request = el("button", "shared-button-primary", t.request);
  request.type = "button";
  request.addEventListener("click", () => {
    if (!profile.offers.length) {
      alert(t.noOffersToRequest);
      return;
    }
    openSwapDialog({
      receiver: { id: profile.id, name: profile.name },
      theirOffers: profile.offers.map((item) => ({ skillId: item.skill.id, name: item.skill.name }))
    });
  });

  const report = el("button", "shared-button-danger", t.report);
  report.type = "button";
  report.addEventListener("click", () =>
    openReportDialog({ reportedUserId: profile.id, reportedName: profile.name })
  );

  actions.append(request, report);
}

// ---------- Ratings ----------

function renderRatings() {
  const list = $("ratingsList");
  list.replaceChildren();

  if (!ratings.length) {
    list.appendChild(el("p", "person-meta", tx().noRatings));
  }

  ratings.forEach((rating) => {
    const item = el("article", "public-rating-item");
    const head = el("div", "person-card-top");
    const who = el("div");
    who.append(
      el("strong", null, rating.rater?.name || "?"),
      el("p", "person-meta", new Date(rating.createdAt).toLocaleDateString(language === "ar" ? "ar-JO" : "en-US"))
    );
    head.append(avatar(rating.rater), who, el("span", "rating-stars score-pill-plain", stars(rating.stars)));
    item.appendChild(head);
    if (rating.comment) item.appendChild(el("p", "public-rating-comment", rating.comment));
    list.appendChild(item);
  });

  const more = $("moreRatings");
  more.hidden = !ratingsMeta || ratings.length >= ratingsMeta.total;
}

async function loadRatings(page) {
  const result = await api(`/users/${userId}/ratings?page=${page}&limit=${RATINGS_PAGE}`);
  ratings = page === 1 ? result.data : ratings.concat(result.data);
  ratingsMeta = result.meta;
  renderRatings();
}

$("moreRatings").addEventListener("click", () => {
  loadRatings((ratingsMeta?.page || 1) + 1).catch((error) => handleSessionError(error));
});

// ---------- Start ----------

async function initializePage() {
  setLanguage(language);

  me = await startSession();
  if (!me) return;

  if (!Number.isInteger(userId) || userId < 1) {
    showError(tx().badId);
    return;
  }

  try {
    const result = await api(`/users/${userId}`);
    profile = result.data;
    document.title = `${profile.name} | Skill Swap`;
    renderProfile();
    await loadRatings(1);
  } catch (error) {
    if (handleSessionError(error)) return;
    showError(error.status === 404 ? tx().notFound : error.message);
  }
}

initializePage();
