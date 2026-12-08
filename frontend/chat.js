
import { api, ApiError, errorMessage } from "./js/api.js";
import { startSession, getSocket, getLanguage, saveLanguage, applyLanguage, handleSessionError } from "./js/session.js";
import { openReportDialog } from "./js/dialogs.js";

const $ = (id) => document.getElementById(id);

let language = getLanguage();
let conversations = [];
let activeSwapId = null;
let socket = null;
let currentUserId = null;
let shownMessageIds = new Set();
let lastMessageId = null;
let firstMessageId = null;   // oldest message shown, for "Load older"
let otherReadUpTo = 0;       // the other person has read my messages up to this id

const translations = {
  en: {
    noConversations: "No accepted conversations yet.",
    loading: "Loading...",
    error: "Something went wrong.",
    serverError: "Unable to connect to the server.",
    noMessages: "No messages yet. Start the conversation!",
    messagePlaceholder: "Write your message...",
    accepted: "Accepted swap",
    completed: "Completed swap",
    typing: "Typing...",
    sent: "Message sent",
    unavailable: "Chat is available after a swap is accepted.",
    online: "Conversation",
    you: "You",
    loadOlder: "Load older messages",
    report: "Report",
    viewProfile: "View profile"
  },
  ar: {
    noConversations: "لا توجد محادثات مقبولة حتى الآن.",
    loading: "جاري التحميل...",
    error: "حدث خطأ. حاول مرة أخرى.",
    serverError: "تعذر الاتصال بالخادم.",
    noMessages: "لا توجد رسائل بعد. ابدأ المحادثة!",
    messagePlaceholder: "اكتب رسالتك...",
    accepted: "طلب تبادل مقبول",
    completed: "طلب تبادل مكتمل",
    typing: "يكتب الآن...",
    sent: "تم إرسال الرسالة",
    unavailable: "المحادثة متاحة بعد قبول طلب التبادل.",
    online: "محادثة",
    you: "أنت",
    loadOlder: "تحميل رسائل أقدم",
    report: "إبلاغ",
    viewProfile: "عرض الملف"
  }
};

const t = (key) => translations[language][key] || key;

function showToast(message) {
  let toast = $("chatToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "chatToast";
    toast.className = "chat-toast";
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => toast.classList.remove("show"), 3000);
}

function handleError(error) {
  if (handleSessionError(error)) return;

  if (error instanceof ApiError) {
    if (error.status === 409) {
      showToast(t("unavailable"));
      return;
    }
  }

  showToast(error.status === 503 ? t("serverError") : t("error"));
}

function getItems(result) {
  const data = result?.data;

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.swaps)) return data.swaps;

  return [];
}

function setLanguage(value) {
  language = value;
  saveLanguage(value);
  applyLanguage(value);

  renderConversations(conversations);
  renderMessagesLanguage();
}

function renderMessagesLanguage() {
  $("messageInput").placeholder =
    language === "ar" ? "اكتب رسالتك..." : "Write your message...";
}

// Shows the person's photo in a round element, or the first letter of the name when there is none.
function fillAvatar(element, person) {
  element.textContent = "";
  element.style.backgroundImage = "";

  if (person?.avatarUrl) {
    element.style.backgroundImage = `url("${encodeURI(person.avatarUrl)}")`;
    element.style.backgroundSize = "cover";
    element.style.backgroundPosition = "center";
  } else {
    element.textContent = person?.name?.charAt(0)?.toUpperCase() || "?";
  }
}

function getOtherPerson(swap) {
  return swap.myRole === "receiver" ? swap.sender : swap.receiver;
}

function renderConversations(items) {
  const container = $("conversationList");
  container.replaceChildren();

  $("conversationCount").textContent = items.length;

  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "conversation-loading";
    empty.textContent = t("noConversations");
    container.appendChild(empty);
    return;
  }

  items.forEach((swap) => {
    const person = getOtherPerson(swap);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "conversation-item";

    if (String(swap.id) === String(activeSwapId)) {
      button.classList.add("selected");
    }

    const avatar = document.createElement("span");
    avatar.className = "conversation-avatar";
    fillAvatar(avatar, person);

    const details = document.createElement("span");
    details.className = "conversation-details";

    const name = document.createElement("strong");
    name.textContent = person?.name || "User";

    const skill = document.createElement("small");
    skill.textContent =
      `${swap.offeredSkill?.name || "—"} ⇄ ${
        swap.requestedSkill?.name || "—"
      }`;

    details.append(name, skill);

    const status = document.createElement("span");
    status.className = "conversation-status";
    status.textContent =
      swap.status === "completed" ? "✓" : "●";

    button.append(avatar, details, status);

    button.addEventListener("click", () => {
      openConversation(swap.id);
    });

    container.appendChild(button);
  });
}

async function loadConversations() {
  try {
    const result = await api(
      "/swaps?box=all&page=1&limit=50"
    );

    conversations = getItems(result).filter((swap) =>
      ["accepted", "completed"].includes(swap.status)
    );

    renderConversations(conversations);

    if (!conversations.length) {
      showEmptyChat();
      return;
    }

    const requestedId = new URLSearchParams(location.search)
      .get("swapId");

    const selected = conversations.find(
      (swap) => String(swap.id) === String(requestedId)
    );

    await openConversation(
      selected ? selected.id : conversations[0].id
    );

  } catch (error) {
    handleError(error);
  }
}

function showEmptyChat() {
  $("chatEmpty").hidden = false;
  $("activeChat").hidden = true;
}

function showActiveChat() {
  $("chatEmpty").hidden = true;
  $("activeChat").hidden = false;
}

async function openConversation(swapId) {
  if (activeSwapId && socket?.connected) {
    socket.emit("chat:leave", { swapId: activeSwapId });
  }

  activeSwapId = swapId;
  shownMessageIds.clear();
  lastMessageId = null;
  firstMessageId = null;
  otherReadUpTo = 0;

  const swap = conversations.find(
    (item) => String(item.id) === String(swapId)
  );

  if (!swap) return;

  const person = getOtherPerson(swap);

  $("chatPersonName").textContent = person?.name || "User";
  fillAvatar($("chatAvatar"), person);

  $("chatStatus").textContent = t("online");

  // "Accepted swap · Python ⇄ Guitar"
  $("swapInfoText").textContent =
    `${swap.status === "completed" ? t("completed") : t("accepted")} · ${
      swap.offeredSkill?.name || "—"} ⇄ ${swap.requestedSkill?.name || "—"}`;

  // The ⋯ button opens the other person's public profile.
  $("chatDetailsButton").onclick = () => {
    if (person?.id) location.href = `user.html?id=${encodeURIComponent(person.id)}`;
  };
  $("chatDetailsButton").title = t("viewProfile");

  showActiveChat();
  renderConversations(conversations);

  const area = $("messagesArea");
  area.replaceChildren();

  const loading = document.createElement("p");
  loading.className = "messages-loading";
  loading.textContent = t("loading");
  area.appendChild(loading);

  const url = new URL(location.href);
  url.searchParams.set("swapId", swapId);
  history.replaceState({}, "", url);

  try {
    const result = await api(
      `/swaps/${encodeURIComponent(swapId)}/messages?limit=30`
    );

    if (String(activeSwapId) !== String(swapId)) return;

    const messages = Array.isArray(result.data) ? result.data : [];

    area.replaceChildren();

    if (!messages.length) {
      const empty = document.createElement("p");
      empty.className = "messages-loading";
      empty.textContent = t("noMessages");
      area.appendChild(empty);
    } else {
      messages.forEach((message) => renderMessage(message));
      firstMessageId = messages[0].id;
    }

    showLoadOlder(result.meta?.hasMore);

    if (lastMessageId && socket?.connected) {
      socket.emit("chat:read", {
        swapId,
        lastMessageId
      });
    }

    if (socket?.connected) {
      socket.emit("chat:join", { swapId }, (ack) => {
        if (ack?.error) showToast(errorMessage(ack.error));
      });
    }

    area.scrollTop = area.scrollHeight;

  } catch (error) {
    area.replaceChildren();
    handleError(error);
  }
}

// Adds one message bubble. prepend = true is used by "Load older".
function renderMessage(message, prepend = false) {
  if (!message?.id || shownMessageIds.has(String(message.id))) {
    return;
  }

  shownMessageIds.add(String(message.id));
  if (!prepend) lastMessageId = message.id;

  const area = $("messagesArea");
  const emptyMessage = area.querySelector(".messages-loading");
  if (emptyMessage) emptyMessage.remove();

  const ownMessage =
    String(message.senderId) === String(currentUserId);

  const wrapper = document.createElement("div");
  wrapper.className = ownMessage
    ? "message-wrapper own-message"
    : "message-wrapper received-message";
  wrapper.dataset.messageId = message.id;

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";

  const body = document.createElement("p");
  body.textContent = message.body || "";

  const time = document.createElement("small");
  time.className = "message-time";

  if (message.createdAt) {
    const date = new Date(message.createdAt);
    time.textContent = date.toLocaleTimeString(
      language === "ar" ? "ar-JO" : "en-US",
      { hour: "2-digit", minute: "2-digit" }
    );
  }

  if (ownMessage) {
    // ✓ = sent, ✓✓ = the other person has read it
    const tick = document.createElement("span");
    tick.className = "read-tick";
    const isRead = message.readAt || message.id <= otherReadUpTo;
    tick.textContent = isRead ? " ✓✓" : " ✓";
    tick.dataset.read = isRead ? "true" : "false";
    time.appendChild(tick);
  } else {
    // Report a message the other person sent
    const report = document.createElement("button");
    report.type = "button";
    report.className = "report-message-button";
    report.textContent = "⚑";
    report.title = t("report");
    report.setAttribute("aria-label", t("report"));
    report.addEventListener("click", () => {
      openReportDialog({
        reportedUserId: message.senderId,
        reportedName: $("chatPersonName").textContent,
        messageId: message.id
      });
    });
    time.appendChild(report);
  }

  bubble.append(body, time);
  wrapper.appendChild(bubble);

  if (prepend) {
    const olderButton = area.querySelector(".load-older-button");
    area.insertBefore(wrapper, olderButton ? olderButton.nextSibling : area.firstChild);
  } else {
    area.appendChild(wrapper);
    area.scrollTop = area.scrollHeight;
  }
}

// Marks my messages up to lastId as read (✓✓).
function markMyMessagesRead(lastId) {
  otherReadUpTo = Math.max(otherReadUpTo, Number(lastId) || 0);

  document.querySelectorAll(".own-message").forEach((wrapper) => {
    if (Number(wrapper.dataset.messageId) <= otherReadUpTo) {
      const tick = wrapper.querySelector(".read-tick");
      if (tick) {
        tick.textContent = " ✓✓";
        tick.dataset.read = "true";
      }
    }
  });
}

// "Load older messages" button at the top of the conversation.
function showLoadOlder(hasMore) {
  const area = $("messagesArea");
  area.querySelector(".load-older-button")?.remove();
  if (!hasMore) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "load-older-button";
  button.textContent = t("loadOlder");
  button.addEventListener("click", loadOlderMessages);
  area.prepend(button);
}

async function loadOlderMessages() {
  if (!activeSwapId || !firstMessageId) return;

  const swapId = activeSwapId;
  const area = $("messagesArea");
  const heightBefore = area.scrollHeight;

  try {
    const result = await api(
      `/swaps/${encodeURIComponent(swapId)}/messages?limit=30&before=${encodeURIComponent(firstMessageId)}`
    );
    if (String(activeSwapId) !== String(swapId)) return;

    const older = Array.isArray(result.data) ? result.data : [];

    // Oldest first from the API: insert from the newest of them backwards.
    [...older].reverse().forEach((message) => renderMessage(message, true));
    if (older.length) firstMessageId = older[0].id;

    showLoadOlder(result.meta?.hasMore);

    // Keep the view on the same message instead of jumping.
    area.scrollTop = area.scrollHeight - heightBefore;
  } catch (error) {
    handleError(error);
  }
}

function connectSocket() {
  // One socket per page, opened by session.js (it also shows request notifications).
  socket = getSocket();
  if (!socket) return;

  socket.on("connect_error", (error) => {
    if (error?.data?.code === "UNAUTHENTICATED") {
      handleSessionError({ status: 401 });
    }
  });

  socket.on("connect", async () => {
    if (!activeSwapId) return;

    socket.emit("chat:join", { swapId: activeSwapId }, (ack) => {
      if (ack?.error) showToast(errorMessage(ack.error));
    });

    if (lastMessageId) {
      socket.emit("chat:read", { swapId: activeSwapId, lastMessageId });

      try {
        const result = await api(
          `/swaps/${encodeURIComponent(activeSwapId)}/messages?after=${encodeURIComponent(lastMessageId)}`
        );

        (result.data || []).forEach((message) => renderMessage(message));
      } catch (error) {
        handleError(error);
      }
    }
  });

  socket.on("chat:message", ({ message }) => {
    if (!message || String(message.swapId) !== String(activeSwapId)) {
      return;
    }

    renderMessage(message);

    // Tell the other person I read it (only for their messages, not mine).
    if (socket.connected && String(message.senderId) !== String(currentUserId)) {
      socket.emit("chat:read", {
        swapId: activeSwapId,
        lastMessageId: message.id
      });
    }
  });

  // The other person read my messages up to lastMessageId → ✓✓
  socket.on("chat:read", ({ swapId, userId, lastMessageId: readUpTo }) => {
    if (String(swapId) !== String(activeSwapId)) return;
    if (String(userId) === String(currentUserId)) return;
    markMyMessagesRead(readUpTo);
  });

  socket.on("chat:typing", ({ swapId }) => {
    if (String(swapId) !== String(activeSwapId)) return;

    $("chatStatus").textContent = t("typing");

    setTimeout(() => {
      if (activeSwapId) {
        $("chatStatus").textContent = t("online");
      }
    }, 3000);
  });
}

async function sendMessage(body) {
  if (!activeSwapId || !body.trim()) return;

  const sendButton = $("sendMessageButton");
  sendButton.disabled = true;

  try {
    if (socket?.connected) {
      socket.emit("chat:send", {
        swapId: activeSwapId,
        body: body.trim()
      }, (ack) => {
        if (ack?.error) {
          showToast(errorMessage(ack.error));
        } else if (ack?.message) {
          renderMessage(ack.message);
        }
      });
    } else {
      const result = await api(
        `/swaps/${encodeURIComponent(activeSwapId)}/messages`,
        {
          method: "POST",
          body: { body: body.trim() }
        }
      );

      if (result?.data) renderMessage(result.data);
    }

    $("messageInput").value = "";

  } catch (error) {
    handleError(error);
  } finally {
    sendButton.disabled = false;
  }
}

$("messageForm").addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage($("messageInput").value);
});

$("messageInput").addEventListener("input", () => {
  if (activeSwapId && socket?.connected) {
    socket.emit("chat:typing", { swapId: activeSwapId });
  }
});

$("conversationSearch").addEventListener("input", (event) => {
  const query = event.target.value.trim().toLowerCase();

  const filtered = conversations.filter((swap) => {
    const person = getOtherPerson(swap);
    return person?.name?.toLowerCase().includes(query);
  });

  renderConversations(filtered);
});

$("languageSelect").addEventListener("change", (event) => {
  setLanguage(event.target.value);
});

async function initializeChat() {
  setLanguage(language);

  const user = await startSession();
  if (!user) return;
  currentUserId = user.id;

  connectSocket();
  await loadConversations();
}

initializeChat();
