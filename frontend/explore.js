
import { api } from "./js/api.js";
import { startSession, getLanguage, saveLanguage, applyLanguage, handleSessionError } from "./js/session.js";
import { openSwapDialog } from "./js/dialogs.js";
import { renderPager, queryParam, avatar } from "./js/ui.js";

// HTML Elements
const searchInput = document.getElementById("searchInput");
const searchButton = document.getElementById("searchButton");
const skillsContainer = document.getElementById("skillsContainer");
const emptyMessage = document.getElementById("emptyMessage");
const skillsCount = document.getElementById("skillsCount");
const languageSelect = document.getElementById("languageSelect");
const pager = document.getElementById("pager");
const filters = {
    categoryId: document.getElementById("categoryFilter"),
    city: document.getElementById("cityFilter"),
    mode: document.getElementById("modeFilter"),
    level: document.getElementById("levelFilter"),
    sort: document.getElementById("sortFilter")
};

const PAGE_SIZE = 12;

let currentLanguage = getLanguage();
let currentPage = 1;
let searchTimer;
let searchNumber = 0;

// Translations
const translations = {
    en: {
        loading: "Loading skills...",
        noResults: "No skills found!",
        noResultsDesc: "Try another skill name or keyword.",
        found: (n) => `${n} ${n === 1 ? "result" : "results"} found ↓`,
        foundNone: "No results. Try a category (e.g. Music) or a member's name.",
        loadError: "Unable to load skills.",
        loadErrorDesc: "Please try again later.",
        offered: "Teaches:",
        wants: "Wants to learn:",
        mine: "Your skill",
        mineButton: "This is your skill",
        wantsNothing: "Nothing listed yet",
        level: "Level:",
        city: "City:",
        rating: "Rating:",
        noRatings: "No ratings yet",
        member: "Skill Swap Community Member",
        request: "🤝 Request Exchange",
        viewProfile: "View profile",
        levels: {
            beginner: "Beginner",
            intermediate: "Intermediate",
            expert: "Expert"
        },
        modes: {
            online: "Online",
            in_person: "In person",
            both: "Online & In person"
        },
        chooseSkill: "Choose the skill you will offer:",
        noOffers: "You don't have any approved skills to offer.",
        addSkill: "Please add an approved skill in your profile first.",
        message: "Write an optional message:",
        requestSent: "Your exchange request has been sent!",
        requestError: "Could not send the request.",
        cancel: "Cancelled.",
        invalidChoice: "Please enter a valid number.",
        login: "Please log in first.",
        suspended: "Your account is suspended.",
        duplicate: "You already have a pending request with this person.",
        search: "Search",
        skills: "Skills"
    },
    ar: {
        loading: "جاري تحميل المهارات...",
        noResults: "لم يتم العثور على مهارات!",
        noResultsDesc: "جرّبي البحث باسم مهارة أخرى.",
        found: (n) => (n === 1 ? "تم العثور على نتيجة واحدة ↓" : n === 2 ? "تم العثور على نتيجتين ↓" : `تم العثور على ${n} نتائج ↓`),
        foundNone: "لا توجد نتائج. جرّبي اسم تصنيف (مثل Music) أو اسم عضو.",
        loadError: "تعذّر تحميل المهارات.",
        loadErrorDesc: "يرجى المحاولة مرة أخرى لاحقًا.",
        offered: "يعلّم:",
        wants: "يريد أن يتعلم:",
        mine: "مهارتك",
        mineButton: "هذه مهارتك",
        wantsNothing: "لم يحدد بعد",
        level: "المستوى:",
        city: "المدينة:",
        rating: "التقييم:",
        noRatings: "لا يوجد تقييمات بعد",
        member: "عضو في مجتمع Skill Swap",
        request: "🤝 طلب تبادل",
        viewProfile: "عرض الملف",
        levels: {
            beginner: "مبتدئ",
            intermediate: "متوسط",
            expert: "متقدم"
        },
        modes: {
            online: "عن بُعد",
            in_person: "وجاهي",
            both: "عن بُعد ووجاهي"
        },
        chooseSkill: "اختاري المهارة التي ستقدمينها:",
        noOffers: "ليس لديك مهارات معتمدة لتقديمها.",
        addSkill: "أضيفي مهارة معتمدة من ملفك الشخصي أولًا.",
        message: "اكتبي رسالة اختيارية:",
        requestSent: "تم إرسال طلب التبادل بنجاح!",
        requestError: "تعذّر إرسال الطلب.",
        cancel: "تم الإلغاء.",
        invalidChoice: "يرجى إدخال رقم صحيح.",
        login: "يرجى تسجيل الدخول أولًا.",
        suspended: "حسابك موقوف.",
        duplicate: "لديك طلب تبادل معلّق مع هذا الشخص بالفعل.",
        search: "بحث",
        skills: "مهارة"
    }
};

function t(key) {
    return translations[currentLanguage][key];
}

// Handle API errors
function handleApiError(error) {
    if (handleSessionError(error)) return;

    if (error.status === 409) {
        alert(error.message || t("duplicate"));
        return;
    }

    alert(error.message || t("requestError"));
}

// Language
function setLanguage(language) {
    currentLanguage = language;
    saveLanguage(language);
    applyLanguage(language);

    searchInput.placeholder = language === "ar"
        ? "ما المهارة التي تريد تعلمها؟"
        : "What do you want to learn?";

    searchButton.textContent = t("search");

    displaySkillsText();
}

function displaySkillsText() {
    if (skillsContainer.children.length === 0) {
        skillsCount.textContent = currentLanguage === "ar"
            ? `0 ${t("skills")}`
            : `0 ${t("skills")}`;
    }
}

languageSelect.addEventListener("change", function () {
    setLanguage(this.value);
    searchSkills(currentPage);
});

// Skill icon
// One icon per catalog category (Marwa's seed), so cards are easy to tell apart.
const CATEGORY_ICONS = {
    "programming": "💻",
    "languages": "🌍",
    "design": "🎨",
    "music": "🎵",
    "business": "📈",
    "academic": "📚",
    "sports and fitness": "🏋️",
    "cooking": "🍳",
    "crafts": "🧶",
    "personal development": "🌱"
};

function getSkillIcon(skillName = "", categoryName = "") {
    const byCategory = CATEGORY_ICONS[categoryName.toLowerCase()];
    if (byCategory) return byCategory;

    const name = skillName.toLowerCase();

    if (name.includes("program") || name.includes("coding") || name.includes("برمج")) return "💻";
    if (name.includes("design") || name.includes("تصميم")) return "🎨";
    if (name.includes("photo") || name.includes("تصوير")) return "📸";
    if (name.includes("video") || name.includes("مونتاج") || name.includes("فيديو")) return "🎬";
    if (name.includes("language") || name.includes("لغة") || name.includes("english")) return "🌍";
    if (name.includes("market") || name.includes("تسويق")) return "📈";
    if (name.includes("cook") || name.includes("طبخ")) return "🍳";

    return "✨";
}

// Empty state
function showEmptyState(title, description) {
    const heading = emptyMessage.querySelector("h3");
    const paragraph = emptyMessage.querySelector("p");

    heading.textContent = title;
    paragraph.textContent = description;

    emptyMessage.style.display = "block";
    skillsContainer.replaceChildren();
    skillsCount.textContent = currentLanguage === "ar" ? `0 ${t("skills")}` : "0 Skills";
}

// Load categories for the filter (and pre-select ?categoryId= from the home page)
async function loadCategories() {
    const result = await api("/categories");

    (result.data || []).forEach(category => {
        filters.categoryId.add(new Option(category.name, category.id));
    });

    const fromUrl = queryParam("categoryId");
    if (fromUrl) filters.categoryId.value = fromUrl;
}

// Create a skill card
function createSkillCard(user) {
    const card = document.createElement("div");
    card.className = user.isMine ? "skill-card skill-card-mine" : "skill-card";

    const skillName = user.skill?.name || "";
    const level = user.skill?.level || "";
    const city = user.city || (currentLanguage === "ar" ? "غير محدد" : "Not specified");

    const icon = document.createElement("div");
    icon.className = "skill-icon";
    icon.textContent = getSkillIcon(skillName, user.skill?.category?.name);

    const title = document.createElement("h3");
    title.textContent = skillName;

    // Photo (or first letter) + name of the member who teaches this skill
    const owner = document.createElement("p");
    owner.className = "skill-owner";
    const ownerName = document.createElement("span");
    ownerName.textContent = user.name || t("member");
    owner.append(avatar(user, "shared-avatar shared-avatar-small"), ownerName);

    // What this person wants to learn: what you could offer them in exchange
    const wants = document.createElement("div");
    wants.className = "skill-wants";
    const wantsLabel = document.createElement("span");
    wantsLabel.className = "skill-wants-label";
    wantsLabel.textContent = t("wants");
    wants.appendChild(wantsLabel);

    const wantList = user.wants || [];
    if (!wantList.length) {
        const none = document.createElement("span");
        none.className = "skill-wants-none";
        none.textContent = t("wantsNothing");
        wants.appendChild(none);
    }
    wantList.slice(0, 4).forEach(want => {
        const chip = document.createElement("span");
        chip.className = "chip teal";
        chip.textContent = want.name;
        wants.appendChild(chip);
    });
    if (wantList.length > 4) {
        const more = document.createElement("span");
        more.className = "chip";
        more.textContent = `+${wantList.length - 4}`;
        wants.appendChild(more);
    }

    const levelText = document.createElement("p");
    levelText.textContent =
        `${t("level")} ${translations[currentLanguage].levels[level] || level}`;

    const cityText = document.createElement("p");
    cityText.textContent = `${t("city")} ${city}`;

    const ratingText = document.createElement("p");

    if (user.ratingCount > 0 && user.ratingAvg != null) {
        ratingText.textContent =
            `⭐ ${t("rating")} ${Number(user.ratingAvg).toFixed(1)} (${user.ratingCount})`;
    } else {
        ratingText.textContent = t("noRatings");
    }

    const requestButton = document.createElement("button");
    requestButton.className = "request-button";
    requestButton.textContent = t("request");

    if (user.isMine) {
        // Your own listing: shown so you can see it as others do, but you can't request yourself.
        requestButton.textContent = t("mineButton");
        requestButton.disabled = true;
        requestButton.classList.add("request-button-mine");
    } else {
        requestButton.addEventListener("click", () => {
            sendRequest(user);
        });
    }

    const profileLink = document.createElement("a");
    profileLink.className = "chip";
    profileLink.href = `user.html?id=${encodeURIComponent(user.id)}`;
    profileLink.textContent = t("viewProfile");

    if (user.isMine) {
        const badge = document.createElement("span");
        badge.className = "mine-badge";
        badge.textContent = t("mine");
        card.appendChild(badge);
    }

    card.append(
        icon,
        title,
        owner,
        levelText,
        cityText,
        ratingText,
        wants,
        profileLink,
        requestButton
    );

    return card;
}

// Search users (one card per matching skill, so the same person can appear twice)
const searchStatus = document.getElementById("searchStatus");

// After pressing Search / Enter, bring the results into view (they are below the search box).
function revealResults() {
    const section = document.querySelector(".results-section");
    const top = section.getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top, behavior: "smooth" });
}

// reveal: true when the user pressed Search or Enter (not while typing)
async function searchSkills(page = 1, { reveal = false } = {}) {
    const thisSearch = ++searchNumber;
    currentPage = page;

    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    const query = searchInput.value.trim();
    if (query) params.set("q", query);

    Object.entries(filters).forEach(([name, input]) => {
        const value = input.value.trim();
        if (value) params.set(name, value);
    });

    showEmptyState(t("loading"), "");
    pager.replaceChildren();

    try {
        const result = await api(`/search/users?${params.toString()}`);

        // Ignore older search results
        if (thisSearch !== searchNumber) return;

        const users = result.data || [];

        skillsContainer.replaceChildren();

        if (users.length === 0) {
            showEmptyState(t("noResults"), t("noResultsDesc"));
            searchStatus.textContent = t("foundNone");
            searchStatus.dataset.state = "none";
            if (reveal) revealResults();
            return;
        }

        emptyMessage.style.display = "none";

        users.forEach(user => {
            skillsContainer.appendChild(createSkillCard(user));
        });

        const total = result.meta?.total ?? users.length;

        skillsCount.textContent = currentLanguage === "ar"
            ? `${total} ${t("skills")}`
            : `${total} Skills`;

        renderPager(pager, result.meta, (p) => searchSkills(p, { reveal: true }), currentLanguage);

        searchStatus.textContent = translations[currentLanguage].found(total);
        searchStatus.dataset.state = "found";
        if (reveal) revealResults();

    } catch (error) {
        if (thisSearch !== searchNumber) return;

        if (handleSessionError(error)) return;

        showEmptyState(t("loadError"), error.message || t("loadErrorDesc"));
    }
}

// Send exchange request: a pop-up to choose my skill and confirm their skill.
// The API needs catalog skill ids (user.skill.id), not my-skill row ids.
async function sendRequest(user) {
    await openSwapDialog({
        receiver: { id: user.id, name: user.name },
        theirOffers: [{ skillId: user.skill.id, name: user.skill.name }],
        requestedSkillId: user.skill.id
    });
}

// Search events
searchButton.addEventListener("click", () => searchSkills(1, { reveal: true }));

// Enter in the search box = the Search button
searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        clearTimeout(searchTimer);
        searchSkills(1, { reveal: true });
    }
});

searchInput.addEventListener("input", function () {
    clearTimeout(searchTimer);

    searchTimer = setTimeout(() => {
        searchSkills(1);
    }, 400);
});

filters.city.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => searchSkills(1), 400);
});

[filters.categoryId, filters.mode, filters.level, filters.sort].forEach(select => {
    select.addEventListener("change", () => searchSkills(1));
});

// Initial page load
async function initializePage() {
    setLanguage(currentLanguage);

    const user = await startSession();
    if (!user) return;

    try {
        await loadCategories();
    } catch (error) {
        handleApiError(error);
    }

    await searchSkills(1);
}

initializePage();
