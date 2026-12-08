// The three pop-up forms used on several pages: send a swap request, rate a swap, report a user/message.
// Each one returns a Promise: the API result when sent, or null when the user closes it.
import { api } from "./api.js";
import { el, showToast } from "./ui.js";
import { getLanguage, handleSessionError } from "./session.js";

const texts = {
  en: {
    swapTitle: (name) => `Request a swap with ${name}`,
    iTeach: "I will teach",
    theyTeach: "They will teach me",
    message: "Message (optional)",
    send: "Send request",
    cancel: "Cancel",
    noOffers: "You have no approved skills to offer yet. Add one in your profile first.",
    goProfile: "Go to my profile",
    swapSent: "Your swap request has been sent!",
    rateTitle: (name) => `Rate your swap with ${name}`,
    comment: "Comment (optional)",
    chooseStars: "Choose 1 to 5 stars.",
    rate: "Submit rating",
    rated: "Thanks for your rating!",
    reportTitle: (name) => `Report ${name}`,
    reportMessageTitle: "Report this message",
    reason: "Why are you reporting? (5–500 characters)",
    reasonShort: "Please write at least 5 characters.",
    report: "Send report",
    reported: "Thanks, an admin will review it.",
    error: "Something went wrong. Please try again."
  },
  ar: {
    swapTitle: (name) => `طلب تبادل مع ${name}`,
    iTeach: "سأعلّم",
    theyTeach: "سيعلّمني",
    message: "رسالة (اختياري)",
    send: "إرسال الطلب",
    cancel: "إلغاء",
    noOffers: "لا توجد لديك مهارات معتمدة لتقديمها بعد. أضف مهارة من ملفك الشخصي أولاً.",
    goProfile: "اذهب إلى ملفي",
    swapSent: "تم إرسال طلب التبادل!",
    rateTitle: (name) => `قيّم التبادل مع ${name}`,
    comment: "تعليق (اختياري)",
    chooseStars: "اختر من 1 إلى 5 نجوم.",
    rate: "إرسال التقييم",
    rated: "شكراً لتقييمك!",
    reportTitle: (name) => `الإبلاغ عن ${name}`,
    reportMessageTitle: "الإبلاغ عن هذه الرسالة",
    reason: "سبب البلاغ (من 5 إلى 500 حرف)",
    reasonShort: "اكتب 5 أحرف على الأقل.",
    report: "إرسال البلاغ",
    reported: "شكراً، سيراجع المشرف البلاغ.",
    error: "حدث خطأ، حاول مرة أخرى."
  }
};

const tx = () => texts[getLanguage()];

/** Builds an empty <dialog> with a title, a form, an error line and Cancel/Submit buttons. */
function createDialog(title, submitLabel) {
  const dialog = el("dialog", "shared-dialog");
  const form = el("form", "shared-dialog-form");
  form.method = "dialog";

  const heading = el("h2", "shared-dialog-title", title);
  const body = el("div", "shared-dialog-body");
  const error = el("p", "shared-dialog-error");
  error.setAttribute("role", "alert");

  const actions = el("div", "shared-dialog-actions");
  const cancel = el("button", "shared-button-secondary", tx().cancel);
  cancel.type = "button";
  const submit = el("button", "shared-button-primary", submitLabel);
  submit.type = "submit";
  actions.append(cancel, submit);

  form.append(heading, body, error, actions);
  dialog.appendChild(form);
  document.body.appendChild(dialog);

  cancel.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove());

  return { dialog, form, body, error, submit, actions };
}

function labeled(labelText, control) {
  const label = el("label", "shared-field");
  label.append(el("span", null, labelText), control);
  return label;
}

/** Puts the server's error (field messages or moderation reason) in the dialog. */
function showError(errorLine, error) {
  if (handleSessionError(error)) return;
  errorLine.textContent = error.details?.[0]?.message || error.message || tx().error;
}

/**
 * Swap request.
 *   receiver:      { id, name }
 *   theirOffers:   [{ skillId, name }]  skills the receiver teaches
 *   requestedSkillId / offeredSkillId:  optional pre-selected choices
 */
export async function openSwapDialog({ receiver, theirOffers, requestedSkillId, offeredSkillId }) {
  const t = tx();

  // My approved offers, as catalog skill ids (the API wants skill ids, not my-skill row ids).
  let myOffers = [];
  try {
    const result = await api("/me/skills");
    myOffers = (result.data?.offers || [])
      .filter((item) => item.skill?.status === "approved")
      .map((item) => ({ skillId: item.skill.id, name: item.skill.name }));
  } catch (error) {
    if (!handleSessionError(error)) showToast(error.message || t.error);
    return null;
  }

  const { dialog, form, body, error, submit, actions } = createDialog(t.swapTitle(receiver.name), t.send);

  if (!myOffers.length) {
    body.appendChild(el("p", null, t.noOffers));
    submit.remove();
    const link = el("a", "shared-button-primary", t.goProfile);
    link.href = "profile.html";
    actions.appendChild(link);
    dialog.showModal();
    return null;
  }

  const mySelect = document.createElement("select");
  myOffers.forEach((skill) => mySelect.add(new Option(skill.name, skill.skillId)));
  if (offeredSkillId) mySelect.value = String(offeredSkillId);

  const theirSelect = document.createElement("select");
  theirOffers.forEach((skill) => theirSelect.add(new Option(skill.name, skill.skillId)));
  if (requestedSkillId) theirSelect.value = String(requestedSkillId);

  const message = document.createElement("textarea");
  message.maxLength = 500;
  message.rows = 3;

  body.append(labeled(t.iTeach, mySelect), labeled(t.theyTeach, theirSelect), labeled(t.message, message));
  dialog.showModal();

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(null));

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      submit.disabled = true;
      error.textContent = "";

      const requestBody = {
        receiverId: receiver.id,
        offeredSkillId: Number(mySelect.value),
        requestedSkillId: Number(theirSelect.value)
      };
      if (message.value.trim()) requestBody.message = message.value.trim();

      try {
        const result = await api("/swaps", { method: "POST", body: requestBody });
        showToast(t.swapSent);
        resolve(result.data);
        dialog.close();
      } catch (err) {
        showError(error, err);
      } finally {
        submit.disabled = false;
      }
    });
  });
}

/** Rating after a completed swap. otherName is the person being rated. */
export function openRatingDialog({ swapId, otherName }) {
  const t = tx();
  const { dialog, form, body, error, submit } = createDialog(t.rateTitle(otherName), t.rate);

  let chosen = 0;
  const starRow = el("div", "shared-star-picker");
  const starButtons = [1, 2, 3, 4, 5].map((value) => {
    const button = el("button", "shared-star", "☆");
    button.type = "button";
    button.setAttribute("aria-label", `${value}`);
    button.addEventListener("click", () => {
      chosen = value;
      starButtons.forEach((b, i) => (b.textContent = i < value ? "★" : "☆"));
    });
    starRow.appendChild(button);
    return button;
  });

  const comment = document.createElement("textarea");
  comment.maxLength = 500;
  comment.rows = 3;

  body.append(starRow, labeled(t.comment, comment));
  dialog.showModal();

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(null));

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!chosen) {
        error.textContent = t.chooseStars;
        return;
      }

      submit.disabled = true;
      const requestBody = { stars: chosen };
      if (comment.value.trim()) requestBody.comment = comment.value.trim();

      try {
        const result = await api(`/swaps/${swapId}/rating`, { method: "POST", body: requestBody });
        showToast(t.rated);
        resolve(result.data);
        dialog.close();
      } catch (err) {
        showError(error, err);
      } finally {
        submit.disabled = false;
      }
    });
  });
}

/** Report a user, or one of their chat messages when messageId is given. */
export function openReportDialog({ reportedUserId, reportedName, messageId }) {
  const t = tx();
  const title = messageId ? t.reportMessageTitle : t.reportTitle(reportedName);
  const { dialog, form, body, error, submit } = createDialog(title, t.report);

  const reason = document.createElement("textarea");
  reason.minLength = 5;
  reason.maxLength = 500;
  reason.rows = 4;
  reason.required = true;

  body.appendChild(labeled(t.reason, reason));
  dialog.showModal();

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(null));

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (reason.value.trim().length < 5) {
        error.textContent = t.reasonShort;
        return;
      }

      submit.disabled = true;
      const requestBody = { reportedUserId, reason: reason.value.trim() };
      if (messageId) requestBody.messageId = messageId;

      try {
        const result = await api("/reports", { method: "POST", body: requestBody });
        showToast(t.reported);
        resolve(result.data);
        dialog.close();
      } catch (err) {
        showError(error, err);
      } finally {
        submit.disabled = false;
      }
    });
  });
}

/**
 * Asks for one line of text (used by the admin page: rename, rejection reason).
 * Resolves with the trimmed text, or null when cancelled.
 */
export function openTextDialog({ title, label, value = "", minLength = 1, maxLength = 255, submitLabel }) {
  const { dialog, form, body, error } = createDialog(title, submitLabel || (getLanguage() === "ar" ? "حفظ" : "Save"));

  const input = document.createElement("input");
  input.type = "text";
  input.value = value;
  input.maxLength = maxLength;
  input.required = true;

  body.appendChild(labeled(label, input));
  dialog.showModal();
  input.focus();

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(null));

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = input.value.trim();

      if (text.length < minLength) {
        error.textContent = getLanguage() === "ar"
          ? `اكتب ${minLength} أحرف على الأقل.`
          : `Please write at least ${minLength} characters.`;
        return;
      }

      resolve(text);
      dialog.close();
    });

  });
}
