
import { api } from "./js/api.js";
import { startSession, getLanguage, saveLanguage, applyLanguage, handleSessionError } from "./js/session.js";

// =====================================
// ELEMENTS
// =====================================

const $ = (id) => document.getElementById(id);

const profileForm = $("profileForm");
const passwordForm = $("passwordForm");
const offersContainer = $("offersContainer");
const wantsContainer = $("wantsContainer");
const skillDialog = $("skillDialog");
const skillForm = $("skillForm");

const DEFAULT_AVATAR = "images/Logo.webp";

let currentLanguage = getLanguage();
let currentUser = null;
let mySkills = { offers: [], wants: [] };
let categories = [];
let editingSkillId = null;
let currentSkillType = "offer";
let catalogSuggestions = [];   // approved skills that match what is typed
let suggestTimer;

// =====================================
// TRANSLATIONS
// =====================================

const translations = {
    en: {
        loading: "Loading...",
        loadError: "Unable to load profile.",
        saveSuccess: "Profile updated successfully!",
        passwordSuccess: "Password updated successfully!",
        avatarSuccess: "Profile photo updated!",
        avatarRemoved: "Profile photo removed.",
        skillAdded: "Skill added successfully!",
        skillUpdated: "Skill updated successfully!",
        skillDeleted: "Skill deleted successfully!",
        confirmDelete: "Are you sure you want to delete this skill?",
        deleteError: "Unable to delete skill.",
        saveError: "Something went wrong. Please try again.",
        noOffers: "You haven't added any teaching skills yet.",
        noWants: "You haven't added any learning skills yet.",
        addSkill: "Add Skill",
        editSkill: "Edit Skill",
        saveSkill: "Save Skill",
        cancel: "Cancel",
        delete: "Delete",
        edit: "Edit",
        pending: "Waiting for admin review",
        approved: "Approved",
        rejected: "Rejected",
        beginner: "Beginner",
        intermediate: "Intermediate",
        expert: "Expert",
        online: "Online",
        in_person: "In Person",
        both: "Online & In Person",
        nameRequired: "Please enter your name.",
        skillRequired: "Please enter a skill name.",
        categoryRequired: "Please choose a category.",
        levelRequired: "Please choose your skill level.",
        chooseCategory: "Choose a category",
        chooseLevel: "Choose your level",
        avatarLimit: "Image must be 2 MB or smaller.",
        avatarType: "Please choose a JPEG, PNG, or WebP image.",
        passwordMismatch: "New password must contain at least 8 characters.",
        passwordFields: "Please complete all password fields.",
        suspended: "Your account is suspended.",
        logout: "Logging out...",
        rejectedReason: "Reason:",
        noRatings: "No ratings yet",
        ratings: "ratings",
        emailUnavailable: "Email cannot be changed here.",
        validationError: "Please check the entered information.",
        rateLimit: "Too many attempts. Please try again later."
    },

    ar: {
        loading: "جاري التحميل...",
        loadError: "تعذّر تحميل الملف الشخصي.",
        saveSuccess: "تم تحديث الملف الشخصي بنجاح!",
        passwordSuccess: "تم تحديث كلمة المرور بنجاح!",
        avatarSuccess: "تم تحديث الصورة الشخصية!",
        avatarRemoved: "تم حذف الصورة الشخصية.",
        skillAdded: "تمت إضافة المهارة بنجاح!",
        skillUpdated: "تم تعديل المهارة بنجاح!",
        skillDeleted: "تم حذف المهارة بنجاح!",
        confirmDelete: "هل أنت متأكدة من حذف هذه المهارة؟",
        deleteError: "تعذّر حذف المهارة.",
        saveError: "حدث خطأ، يرجى المحاولة مرة أخرى.",
        noOffers: "لم تضيفي مهارات للتعليم بعد.",
        noWants: "لم تضيفي مهارات للتعلم بعد.",
        addSkill: "إضافة مهارة",
        editSkill: "تعديل المهارة",
        saveSkill: "حفظ المهارة",
        cancel: "إلغاء",
        delete: "حذف",
        edit: "تعديل",
        pending: "بانتظار مراجعة الإدارة",
        approved: "معتمدة",
        rejected: "مرفوضة",
        beginner: "مبتدئ",
        intermediate: "متوسط",
        expert: "متقدم",
        online: "عن بُعد",
        in_person: "وجاهي",
        both: "عن بُعد ووجاهي",
        nameRequired: "يرجى إدخال الاسم.",
        skillRequired: "يرجى إدخال اسم المهارة.",
        categoryRequired: "يرجى اختيار التصنيف.",
        levelRequired: "يرجى اختيار المستوى.",
        chooseCategory: "اختاري التصنيف",
        chooseLevel: "اختاري مستواك",
        avatarLimit: "يجب ألا يتجاوز حجم الصورة 2 ميجابايت.",
        avatarType: "اختاري صورة بصيغة JPEG أو PNG أو WebP.",
        passwordMismatch: "يجب ألا تقل كلمة المرور الجديدة عن 8 أحرف.",
        passwordFields: "يرجى تعبئة جميع حقول كلمة المرور.",
        suspended: "حسابك موقوف.",
        logout: "جاري تسجيل الخروج...",
        rejectedReason: "السبب:",
        noRatings: "لا يوجد تقييمات بعد",
        ratings: "تقييم",
        emailUnavailable: "لا يمكن تغيير البريد الإلكتروني من هنا.",
        validationError: "يرجى التأكد من المعلومات المدخلة.",
        rateLimit: "محاولات كثيرة. يرجى المحاولة لاحقًا."
    }
};

function t(key) {
    return translations[currentLanguage][key] || key;
}

// =====================================
// NOTIFICATIONS
// =====================================

function notify(message) {
    let toast = $("profileToast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "profileToast";

        Object.assign(toast.style, {
            position: "fixed",
            bottom: "25px",
            right: "25px",
            zIndex: "9999",
            padding: "14px 22px",
            borderRadius: "10px",
            background: "#102A56",
            color: "#FFFFFF",
            boxShadow: "0 5px 20px rgba(0,0,0,.15)",
            maxWidth: "90%",
            fontSize: "14px"
        });

        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.style.display = "block";

    clearTimeout(toast.hideTimer);

    toast.hideTimer = setTimeout(() => {
        toast.style.display = "none";
    }, 3500);
}

// =====================================
// ERROR HANDLING
// =====================================

function handleError(error) {
    if (handleSessionError(error)) return;

    if (error.status === 422) {
        const message = error.details?.[0]?.message ||
            error.message ||
            t("validationError");

        notify(message);
        return;
    }

    if (error.status === 409) {
        notify(error.message || t("saveError"));
        return;
    }

    if (error.status === 413) {
        notify(t("avatarLimit"));
        return;
    }

    if (error.status === 429) {
        notify(t("rateLimit"));
        return;
    }

    notify(error.message || t("saveError"));
}

// =====================================
// LANGUAGE
// =====================================

function setLanguage(language) {
    currentLanguage = language;
    saveLanguage(language);
    applyLanguage(language);

    if (currentUser) {
        renderProfile(currentUser);
    }

    renderSkills();
    populateCategories();

    $("skillName").placeholder =
        language === "ar" ? "مثال: التصميم الجرافيكي" : "e.g. Graphic Design";

    $("skillDescription").placeholder =
        language === "ar" ? "اكتبي وصفًا للمهارة..." : "Describe your skill...";
}

$("languageSelect").addEventListener("change", function () {
    setLanguage(this.value);
});

// =====================================
// LOAD PROFILE
// =====================================

async function loadProfile() {
    try {
        const result = await api("/me");

        currentUser = result.data;

        renderProfile(currentUser);

    } catch (error) {
        handleError(error);
        throw error;
    }
}

// =====================================
// DISPLAY PROFILE
// =====================================

function renderProfile(user) {
    $("profileName").textContent = user.name || "";
    $("profileEmail").textContent = user.email || "";
    $("profileCity").textContent = user.city || "";

    $("fullName").value = user.name || "";
    $("email").value = user.email || "";
    $("city").value = user.city || "";
    $("bio").value = user.bio || "";

    $("learningMode").value = user.learningMode || "online";

    $("profileAvatar").src = user.avatarUrl || DEFAULT_AVATAR;

    $("profileRating").textContent =
        user.ratingAvg == null ? "0.0" : Number(user.ratingAvg).toFixed(1);

    $("ratingCount").textContent =
        `(${user.ratingCount || 0} ${t("ratings")})`;
}

// =====================================
// UPDATE PROFILE
// =====================================

profileForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const name = $("fullName").value.trim();

    if (name.length < 2) {
        notify(t("nameRequired"));
        return;
    }

    const body = {
        name,
        bio: $("bio").value.trim(),
        city: $("city").value.trim(),
        learningMode: $("learningMode").value
    };

    try {
        const result = await api("/me", {
            method: "PATCH",
            body
        });

        currentUser = result.data || {
            ...currentUser,
            ...body
        };

        renderProfile(currentUser);
        notify(t("saveSuccess"));

    } catch (error) {
        handleError(error);
    }
});

// =====================================
// AVATAR UPLOAD
// =====================================

$("avatarInput").addEventListener("change", async function () {
    const file = this.files[0];

    if (!file) return;

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
        notify(t("avatarType"));
        this.value = "";
        return;
    }

    if (file.size > 2 * 1024 * 1024) {
        notify(t("avatarLimit"));
        this.value = "";
        return;
    }

    const previewUrl = URL.createObjectURL(file);

    $("profileAvatar").src = previewUrl;

    const formData = new FormData();
    formData.append("avatar", file);

    try {
        const result = await api("/me/avatar", {
            method: "PUT",
            formData
        });

        currentUser.avatarUrl = result.data.avatarUrl;

        $("profileAvatar").src =
            result.data.avatarUrl || DEFAULT_AVATAR;

        notify(t("avatarSuccess"));

    } catch (error) {
        $("profileAvatar").src =
            currentUser.avatarUrl || DEFAULT_AVATAR;

        handleError(error);

    } finally {
        URL.revokeObjectURL(previewUrl);
        this.value = "";
    }
});

// =====================================
// REMOVE AVATAR
// =====================================

$("removeAvatarButton").addEventListener("click", async function () {
    try {
        await api("/me/avatar", {
            method: "DELETE"
        });

        currentUser.avatarUrl = null;
        $("profileAvatar").src = DEFAULT_AVATAR;

        notify(t("avatarRemoved"));

    } catch (error) {
        handleError(error);
    }
});

// =====================================
// CHANGE PASSWORD
// =====================================

passwordForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const currentPassword = $("currentPassword").value;
    const newPassword = $("newPassword").value;

    if (!currentPassword || !newPassword) {
        notify(t("passwordFields"));
        return;
    }

    if (newPassword.length < 8 || newPassword.length > 72) {
        notify(t("passwordMismatch"));
        return;
    }

    try {
        await api("/me/password", {
            method: "PATCH",
            body: {
                currentPassword,
                newPassword
            }
        });

        passwordForm.reset();
        notify(t("passwordSuccess"));

    } catch (error) {
        handleError(error);
    }
});

// =====================================
// LOAD MY SKILLS
// =====================================

async function loadMySkills() {
    const result = await api("/me/skills");

    mySkills = {
        offers: result.data?.offers || [],
        wants: result.data?.wants || []
    };

    renderSkills();
}

// =====================================
// LOAD CATEGORIES
// =====================================

async function loadCategories() {
    const result = await api("/categories");

    categories = result.data || [];

    populateCategories();
}

function populateCategories() {
    const select = $("skillCategory");
    const previousValue = select.value;

    select.replaceChildren();

    const firstOption = document.createElement("option");
    firstOption.value = "";
    firstOption.textContent = t("chooseCategory");

    select.appendChild(firstOption);

    categories.forEach(category => {
        const option = document.createElement("option");

        option.value = category.id;
        option.textContent = category.name;

        select.appendChild(option);
    });

    if (categories.some(category =>
        String(category.id) === String(previousValue)
    )) {
        select.value = previousValue;
    }
}

// =====================================
// RENDER SKILLS
// =====================================

function renderSkills() {
    renderSkillList("offer", offersContainer, mySkills.offers);
    renderSkillList("want", wantsContainer, mySkills.wants);
}

function renderSkillList(type, container, items) {
    container.replaceChildren();

    if (items.length === 0) {
        const empty = document.createElement("p");

        empty.className = "loading-text";
        empty.textContent = type === "offer"
            ? t("noOffers")
            : t("noWants");

        container.appendChild(empty);
        return;
    }

    items.forEach(item => {
        const card = document.createElement("div");
        card.className = "skill-item";

        const info = document.createElement("div");

        const title = document.createElement("h4");
        title.textContent = item.skill?.name || "";

        const details = document.createElement("p");

        const parts = [];

        if (type === "offer" && item.level) {
            parts.push(t(item.level));
        }

        if (item.skill?.category?.name) {
            parts.push(item.skill.category.name);
        }

        details.textContent = parts.join(" • ");

        const status = document.createElement("p");
        status.className = "skill-status";

        const skillStatus = item.skill?.status || "pending";

        status.textContent = t(skillStatus);

        if (skillStatus === "pending") {
            status.style.color = "#B7791F";
        } else if (skillStatus === "approved") {
            status.style.color = "#15966A";
        } else {
            status.style.color = "#D34D5B";
        }

        info.append(title, details, status);

        if (skillStatus === "rejected" && item.skill?.rejectionReason) {
            const reason = document.createElement("p");

            reason.textContent =
                `${t("rejectedReason")} ${item.skill.rejectionReason}`;

            reason.style.color = "#D34D5B";
            info.appendChild(reason);
        }

        const actions = document.createElement("div");
        actions.style.display = "flex";
        actions.style.gap = "6px";
        actions.style.flexShrink = "0";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.textContent = t("edit");

        editButton.addEventListener("click", () => {
            openEditSkill(item, type);
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = t("delete");

        deleteButton.addEventListener("click", () => {
            deleteSkill(item.id);
        });

        actions.append(editButton, deleteButton);
        card.append(info, actions);

        container.appendChild(card);
    });
}

// =====================================
// OPEN ADD SKILL DIALOG
// =====================================

function openAddSkill(type) {
    editingSkillId = null;
    currentSkillType = type;

    skillForm.reset();
    $("skillName").disabled = false;
    $("skillCategory").disabled = false;

    $("dialogTitle").textContent = t("addSkill");
    skillDialog.querySelector('[type="submit"]').textContent =
        t("saveSkill");

    $("skillLevelGroup").style.display =
        type === "offer" ? "flex" : "none";

    skillDialog.showModal();
}

$("addOfferButton").addEventListener("click", () => {
    openAddSkill("offer");
});

$("addWantButton").addEventListener("click", () => {
    openAddSkill("want");
});

// =====================================
// OPEN EDIT SKILL
// =====================================

function openEditSkill(item, type) {
    editingSkillId = item.id;
    currentSkillType = type;

    skillForm.reset();

    $("dialogTitle").textContent = t("editSkill");

    skillDialog.querySelector('[type="submit"]').textContent =
        t("saveSkill");

    $("skillName").value = item.skill?.name || "";
    $("skillCategory").value = item.skill?.category?.id || "";
    $("skillLevel").value = item.level || "beginner";
    $("skillDescription").value = item.description || "";

    $("skillName").disabled = true;
    $("skillCategory").disabled = true;

    $("skillLevelGroup").style.display =
        type === "offer" ? "flex" : "none";

    skillDialog.showModal();
}

// =====================================
// SKILL NAME SUGGESTIONS (catalog autocomplete)
// =====================================

$("skillName").addEventListener("input", () => {
    clearTimeout(suggestTimer);

    suggestTimer = setTimeout(async () => {
        const query = $("skillName").value.trim();
        if (query.length < 1) return;

        try {
            const result = await api(`/skills?q=${encodeURIComponent(query)}`);
            catalogSuggestions = result.data || [];

            const list = $("skillSuggestions");
            list.replaceChildren();

            catalogSuggestions.forEach(skill => {
                const option = document.createElement("option");
                option.value = skill.name;
                list.appendChild(option);
            });
        } catch {
            // Suggestions are optional.
        }
    }, 250);
});

// The catalog skill with exactly this name (case-insensitive), if any.
function findCatalogSkill(name) {
    const wanted = name.trim().toLowerCase();
    return catalogSuggestions.find(skill => skill.name.toLowerCase() === wanted);
}

// =====================================
// SAVE SKILL
// =====================================

skillForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const skillName = $("skillName").value.trim();
    const categoryId = $("skillCategory").value;
    const description = $("skillDescription").value.trim();

    if (!editingSkillId && skillName.length < 2) {
        notify(t("skillRequired"));
        return;
    }

    // A skill picked from the catalog is sent by id and needs no category.
    const catalogSkill = editingSkillId ? null : findCatalogSkill(skillName);

    if (!editingSkillId && !catalogSkill && !categoryId) {
        notify(t("categoryRequired"));
        return;
    }

    if (currentSkillType === "offer" && !$("skillLevel").value) {
        notify(t("levelRequired"));
        return;
    }

    try {
        if (editingSkillId) {
            const body = {
                description
            };

            if (currentSkillType === "offer") {
                body.level = $("skillLevel").value;
            }

            await api(`/me/skills/${editingSkillId}`, {
                method: "PATCH",
                body
            });

            notify(t("skillUpdated"));

        } else {
            const body = catalogSkill
                ? { type: currentSkillType, skillId: catalogSkill.id, description }
                : { type: currentSkillType, skillName, categoryId: Number(categoryId), description };

            if (currentSkillType === "offer") {
                body.level = $("skillLevel").value;
            }

            await api("/me/skills", {
                method: "POST",
                body
            });

            notify(t("skillAdded"));
        }

        skillDialog.close();

        await loadMySkills();

    } catch (error) {
        handleError(error);
    }
});

// =====================================
// DELETE SKILL
// =====================================

async function deleteSkill(id) {
    if (!confirm(t("confirmDelete"))) return;

    try {
        await api(`/me/skills/${id}`, {
            method: "DELETE"
        });

        notify(t("skillDeleted"));

        await loadMySkills();

    } catch (error) {
        handleError(error);
    }
}

// =====================================
// CLOSE DIALOG
// =====================================

$("closeSkillDialog").addEventListener("click", () => {
    skillDialog.close();
});

skillDialog.addEventListener("click", event => {
    if (event.target === skillDialog) {
        skillDialog.close();
    }
});

skillDialog.addEventListener("close", () => {
    $("skillName").disabled = false;
    $("skillCategory").disabled =false;
});

// =====================================
// INITIALIZE
// =====================================

async function initializePage() {
    setLanguage(currentLanguage);

    const user = await startSession();
    if (!user) return;

    try {
        await Promise.all([
            loadProfile(),
            loadMySkills(),
            loadCategories()
        ]);

    } catch (error) {
        console.error("Profile initialization error:", error);
    }
}

initializePage();
 