
import { api } from "./js/api.js";
import { startSession, getLanguage, saveLanguage, applyLanguage, handleSessionError, refreshRequestsBadge } from "./js/session.js";
import { openRatingDialog } from "./js/dialogs.js";
import { renderPager, avatar as avatarOf, queryParam } from "./js/ui.js";

// =====================================
// ELEMENTS
// =====================================

const $ = (id) => document.getElementById(id);

const requestsContainer = $("requestsContainer");
const emptyMessage = $("emptyMessage");
const statusFilter = $("statusFilter");
const languageSelect = $("languageSelect");
const pager = $("pager");

const PAGE_SIZE = 10;

let currentLanguage = getLanguage();
let currentBox = "incoming";
let currentPage = 1;
let lastMeta = null;
let requests = [];

// =====================================
// TRANSLATIONS
// =====================================

const translations = {
    en: {
        loading: "Loading requests...",
        loadError: "Unable to load requests.",
        noRequests: "No requests found",
        noRequestsText: "Your skill exchange requests will appear here.",
        incoming: "Incoming Requests",
        outgoing: "Sent Requests",
        pending: "Pending",
        accepted: "Accepted",
        rejected: "Rejected",
        cancelled: "Cancelled",
        completed: "Completed",
        accept: "Accept",
        reject: "Reject",
        cancel: "Cancel Request",
        complete: "Mark as Completed",
        offered: "Offers",
        requested: "Wants in exchange",
        from: "From",
        to: "To",
        confirmReject: "Are you sure you want to reject this request?",
        confirmCancel: "Are you sure you want to cancel this request?",
        acceptSuccess: "Request accepted successfully!",
        rejectSuccess: "Request rejected.",
        cancelSuccess: "Request cancelled.",
        completeSuccess: "Completion confirmed!",
        confirmComplete: "Are you sure you have completed this skill exchange?",
        error: "Something went wrong. Please try again.",
        suspended: "Your account is suspended.",
        rateLimit: "Too many attempts. Please try again later.",
        you: "You",
        waiting: "Waiting for the other person to confirm completion",
        bothCompleted: "Both users confirmed completion.",
        openChat: "Open chat",
        rate: "Rate",
        rated: "Rated ✓",
        waitingReply: "Waiting for reply"
    },

    ar: {
        loading: "جاري تحميل الطلبات...",
        loadError: "تعذّر تحميل الطلبات.",
        noRequests: "لا توجد طلبات",
        noRequestsText: "ستظهر طلبات تبادل المهارات هنا.",
        incoming: "الطلبات الواردة",
        outgoing: "الطلبات المرسلة",
        pending: "قيد الانتظار",
        accepted: "مقبولة",
        rejected: "مرفوضة",
        cancelled: "ملغاة",
        completed: "مكتملة",
        accept: "قبول",
        reject: "رفض",
        cancel: "إلغاء الطلب",
        complete: "تأكيد الإكمال",
        offered: "يقدم",
        requested: "يريد مقابلها",
        from: "من",
        to: "إلى",
        confirmReject: "هل أنت متأكدة من رفض هذا الطلب؟",
        confirmCancel: "هل أنت متأكدة من إلغاء هذا الطلب؟",
        acceptSuccess: "تم قبول الطلب بنجاح!",
        rejectSuccess: "تم رفض الطلب.",
        cancelSuccess: "تم إلغاء الطلب.",
        completeSuccess: "تم تأكيد إكمال التبادل!",
        confirmComplete: "هل أنت متأكدة من إكمال تبادل المهارات؟",
        error: "حدث خطأ، يرجى المحاولة مرة أخرى.",
        suspended: "حسابك موقوف.",
        rateLimit: "محاولات كثيرة. يرجى المحاولة لاحقًا.",
        you: "أنتِ",
        waiting: "بانتظار تأكيد الطرف الآخر للإكمال",
        bothCompleted: "أكد الطرفان إكمال التبادل.",
        openChat: "فتح المحادثة",
        rate: "تقييم",
        rated: "تم التقييم ✓",
        waitingReply: "بانتظار الرد"
    }
};

function t(key) {
    return translations[currentLanguage][key] || key;
}

// =====================================
// NOTIFICATIONS
// =====================================

function notify(message) {
    let toast = $("requestsToast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "requestsToast";

        Object.assign(toast.style, {
            position: "fixed",
            bottom: "25px",
            right: "25px",
            zIndex: "9999",
            padding: "14px 22px",
            borderRadius: "12px",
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
        notify(
            error.details?.[0]?.message ||
            error.message ||
            t("error")
        );
        return;
    }

    if (error.status === 429) {
        notify(t("rateLimit"));
        return;
    }

    notify(error.message || t("error"));

    // 409: the swap changed in the meantime (e.g. the other person cancelled); show its new state.
    if (error.status === 409) loadRequests();
}

// =====================================
// LANGUAGE
// =====================================

function setLanguage(language) {
    currentLanguage = language;
    saveLanguage(language);
    applyLanguage(language);

    document.querySelectorAll(".tab-button").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.box === currentBox
        );
    });

    renderRequests();
}

languageSelect.addEventListener("change", function () {
    setLanguage(this.value);
});

// =====================================
// REQUEST TABS
// =====================================

document.querySelectorAll(".tab-button").forEach(button => {
    button.addEventListener("click", () => {
        currentBox = button.dataset.box;

        document.querySelectorAll(".tab-button").forEach(tab => {
            tab.classList.toggle("active", tab === button);
        });

        loadRequests(1);
    });
});

// =====================================
// STATUS FILTER
// =====================================

statusFilter.addEventListener("change", () => {
    loadRequests(1);
});

// =====================================
// LOAD REQUESTS
// =====================================

async function loadRequests(page = currentPage) {
    currentPage = page;
    requestsContainer.replaceChildren();
    pager.replaceChildren();
    emptyMessage.hidden = true;

    const loading = document.createElement("p");
    loading.className = "loading-text";
    loading.textContent = t("loading");

    requestsContainer.appendChild(loading);

    const params = new URLSearchParams({
        box: currentBox,
        page: String(page),
        limit: String(PAGE_SIZE)
    });

    if (statusFilter.value) {
        params.set("status", statusFilter.value);
    }

    try {
        const result = await api(`/swaps?${params.toString()}`);

        const data = result.data;

        requests = Array.isArray(data) ? data : [];
        lastMeta = result.meta;

        renderRequests();

    } catch (error) {
        requestsContainer.replaceChildren();
        handleError(error);
    }
}

// =====================================
// RENDER REQUESTS
// =====================================

function renderRequests() {
    requestsContainer.replaceChildren();

    if (!requests.length) {
        emptyMessage.hidden = false;

        const heading = emptyMessage.querySelector("h3");
        const paragraph = emptyMessage.querySelector("p");

        heading.textContent = t("noRequests");
        paragraph.textContent = t("noRequestsText");

        return;
    }

    emptyMessage.hidden = true;

    requests.forEach(request => {
        const card = createRequestCard(request);
        requestsContainer.appendChild(card);
    });

    renderPager(pager, lastMeta, loadRequests, currentLanguage);
}

// =====================================
// CREATE REQUEST CARD
// =====================================

function createRequestCard(request) {
    const card = document.createElement("article");
    card.className = "request-card";

    // myRole tells which side I am, so the "All" tab works too.
    const iAmReceiver = request.myRole === "receiver";
    const person = iAmReceiver ? request.sender : request.receiver;

    const personName = person?.name || "User";

    const status = request.status || "pending";

    // Card header
    const header = document.createElement("div");
    header.className = "request-card-header";

    const personInfo = document.createElement("div");
    personInfo.className = "request-person";

    // Photo, or the first letter of the name when there is none
    const avatar = avatarOf(person, "request-avatar");

    const name = document.createElement("h3");
    const nameLink = document.createElement("a");
    nameLink.href = `user.html?id=${encodeURIComponent(person?.id)}`;
    nameLink.textContent = personName;
    nameLink.style.color = "inherit";
    nameLink.style.textDecoration = "none";
    name.appendChild(nameLink);

    personInfo.append(avatar, name);

    const statusBadge = document.createElement("span");
    statusBadge.className = `status-badge status-${status}`;
    statusBadge.textContent = t(status);

    header.append(personInfo, statusBadge);

    // Skills information
    const skills = document.createElement("div");
    skills.className = "request-skills";

    const offered = document.createElement("div");
    offered.className = "request-skill-box";

    const offeredLabel = document.createElement("span");
    offeredLabel.textContent = t("offered");

    const offeredName = document.createElement("strong");
    offeredName.textContent =
        request.offeredSkill?.name || "—";

    offered.append(offeredLabel, offeredName);

    const exchangeIcon = document.createElement("span");
    exchangeIcon.className = "exchange-icon";
    exchangeIcon.textContent = "⇄";

    const requested = document.createElement("div");
    requested.className = "request-skill-box";

    const requestedLabel = document.createElement("span");
    requestedLabel.textContent = t("requested");

    const requestedName = document.createElement("strong");
    requestedName.textContent =
        request.requestedSkill?.name || "—";

    requested.append(requestedLabel, requestedName);

    skills.append(offered, exchangeIcon, requested);

    // Optional message
    const content = document.createElement("div");
    content.className = "request-message";

    if (request.message) {
        const message = document.createElement("p");
        message.textContent = request.message;
        content.appendChild(message);
    }

    // Completion information
    if (status === "accepted") {
        const completion = document.createElement("p");
        completion.className = "completion-info";

        const myCompleted = iAmReceiver
            ? request.receiverCompleted
            : request.senderCompleted;

        const otherCompleted = iAmReceiver
            ? request.senderCompleted
            : request.receiverCompleted;

        if (myCompleted && otherCompleted) {
            completion.textContent = t("bothCompleted");
        } else if (myCompleted || otherCompleted) {
            completion.textContent = t("waiting");
        }

        if (completion.textContent) {
            content.appendChild(completion);
        }
    }

    // Action buttons
    const actions = document.createElement("div");
    actions.className = "request-actions";

    if (status === "pending" && iAmReceiver) {
        actions.append(
            createActionButton(
                t("accept"),
                "accept-button",
                () => performAction(request.id, "accept")
            ),
            createActionButton(
                t("reject"),
                "reject-button",
                () => performAction(request.id, "reject")
            )
        );
    }

    if (status === "pending" && !iAmReceiver) {
        const waiting = document.createElement("span");
        waiting.className = "waiting-note";
        waiting.textContent = t("waitingReply");

        actions.append(
            waiting,
            createActionButton(
                t("cancel"),
                "cancel-button",
                () => performAction(request.id, "cancel")
            )
        );
    }

    // Chat is open for accepted and completed swaps.
    if (status === "accepted" || status === "completed") {
        const chatLink = document.createElement("a");
        chatLink.className = "accept-button";
        chatLink.href = `chat.html?swapId=${encodeURIComponent(request.id)}`;
        chatLink.textContent = t("openChat");
        chatLink.style.textDecoration = "none";
        actions.appendChild(chatLink);
    }

    // After completion each side can rate the other once.
    if (status === "completed") {
        if (request.iRated) {
            const rated = document.createElement("span");
            rated.className = "waiting-note";
            rated.textContent = t("rated");
            actions.appendChild(rated);
        } else {
            actions.appendChild(
                createActionButton(t("rate"), "complete-button", async () => {
                    const rating = await openRatingDialog({ swapId: request.id, otherName: personName });
                    if (rating) await loadRequests();
                })
            );
        }
    }

    if (status === "accepted") {
        const myCompleted = iAmReceiver
            ? request.receiverCompleted
            : request.senderCompleted;

        if (!myCompleted) {
            actions.appendChild(
                createActionButton(
                    t("complete"),
                    "complete-button",
                    () => performAction(request.id, "complete")
                )
            );
        }
    }

    card.append(header, skills, content, actions);

    return card;
}

// =====================================
// ACTION BUTTON
// =====================================

function createActionButton(label, className, callback) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", callback);

    return button;
}

// =====================================
// PERFORM REQUEST ACTION
// =====================================

async function performAction(id, action) {
    const confirmations = {
        reject: t("confirmReject"),
        cancel: t("confirmCancel"),
        complete: t("confirmComplete")
    };

    if (confirmations[action] && !confirm(confirmations[action])) {
        return;
    }

    try {
        await api(`/swaps/${id}/${action}`, {
            method: "POST"
        });

        const successMessages = {
            accept: t("acceptSuccess"),
            reject: t("rejectSuccess"),
            cancel: t("cancelSuccess"),
            complete: t("completeSuccess")
        };

        notify(successMessages[action]);

        refreshRequestsBadge();
        await loadRequests();

    } catch (error) {
        handleError(error);
    }
}

// =====================================
// INITIALIZE
// =====================================

// Live updates: a new request or a change made by the other person reloads the list.
window.addEventListener("skillswap:swap", () => loadRequests());

async function initializePage() {
    setLanguage(currentLanguage);

    const user = await startSession();
    if (!user) return;

    // The dashboard's "Completed swaps" card links here with ?status=completed
    const wanted = queryParam("status");
    if (wanted && [...statusFilter.options].some(o => o.value === wanted)) {
        statusFilter.value = wanted;
        currentBox = "all";
        document.querySelectorAll(".tab-button").forEach(tab => {
            tab.classList.toggle("active", tab.dataset.box === "all");
        });
    }

    await loadRequests(1);
}

initializePage();
