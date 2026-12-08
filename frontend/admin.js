// Admin dashboard: overview numbers, skill moderation, categories, users and reports.
// Every call goes to /api/admin/... which answers 403 for non-admins.
import { api } from "./js/api.js";
import { startSession, getLanguage, saveLanguage, applyLanguage, handleSessionError } from "./js/session.js";
import { openTextDialog } from "./js/dialogs.js";
import { el, showToast, renderPager } from "./js/ui.js";

const $ = (id) => document.getElementById(id);

const PAGE_SIZE = 15;

let language = getLanguage();
let me = null;
let categories = [];
let currentTab = "stats";
let searchTimer;

const texts = {
  en: {
    stats: {
      users: "Users", suspendedUsers: "Suspended", activeSwaps: "Active swaps",
      completedSwaps: "Completed swaps", pendingSkills: "Skills to review", openReports: "Open reports"
    },
    col: {
      name: "Name", category: "Category", status: "Status", addedBy: "Added by", usedBy: "Used by",
      actions: "Actions", skills: "Skills", email: "Email", role: "Role", city: "City", rating: "Rating",
      joined: "Joined", report: "Report", reporter: "From", reported: "About", date: "Date"
    },
    status: {
      pending: "Pending", approved: "Approved", rejected: "Rejected", active: "Active",
      suspended: "Suspended", open: "Open", resolved: "Resolved", dismissed: "Dismissed"
    },
    approve: "Approve", reject: "Reject", edit: "Rename", delete: "Delete",
    suspend: "Suspend", activate: "Activate", resolve: "Resolve", dismiss: "Dismiss",
    suspendUser: "Suspend user",
    rejectTitle: (name) => `Reject "${name}"`,
    rejectLabel: "Reason shown to the member (5–255 characters)",
    renameTitle: "Rename",
    newName: "New name",
    confirmDelete: (name) => `Delete "${name}"? This cannot be undone.`,
    confirmSuspend: (name) => `Suspend ${name}? They will be logged out immediately.`,
    saved: "Saved.",
    empty: "Nothing here.",
    none: "—",
    byModeration: (source) => `decided by ${source}`,
    messageLabel: "Reported message:",
    error: "Something went wrong."
  },
  ar: {
    stats: {
      users: "المستخدمون", suspendedUsers: "الموقوفون", activeSwaps: "تبادلات جارية",
      completedSwaps: "تبادلات مكتملة", pendingSkills: "مهارات للمراجعة", openReports: "بلاغات مفتوحة"
    },
    col: {
      name: "الاسم", category: "التصنيف", status: "الحالة", addedBy: "أضافها", usedBy: "يستخدمها",
      actions: "إجراءات", skills: "المهارات", email: "البريد", role: "الدور", city: "المدينة", rating: "التقييم",
      joined: "انضم", report: "البلاغ", reporter: "من", reported: "عن", date: "التاريخ"
    },
    status: {
      pending: "قيد المراجعة", approved: "معتمدة", rejected: "مرفوضة", active: "نشط",
      suspended: "موقوف", open: "مفتوح", resolved: "تمت معالجته", dismissed: "مرفوض"
    },
    approve: "اعتماد", reject: "رفض", edit: "إعادة تسمية", delete: "حذف",
    suspend: "إيقاف", activate: "تفعيل", resolve: "معالجة", dismiss: "رفض البلاغ",
    suspendUser: "إيقاف المستخدم",
    rejectTitle: (name) => `رفض "${name}"`,
    rejectLabel: "السبب الذي سيظهر للعضو (5–255 حرفاً)",
    renameTitle: "إعادة تسمية",
    newName: "الاسم الجديد",
    confirmDelete: (name) => `حذف "${name}"؟ لا يمكن التراجع.`,
    confirmSuspend: (name) => `إيقاف ${name}؟ سيتم تسجيل خروجه فوراً.`,
    saved: "تم الحفظ.",
    empty: "لا يوجد شيء هنا.",
    none: "—",
    byModeration: (source) => `بقرار ${source}`,
    messageLabel: "الرسالة المبلّغ عنها:",
    error: "حدث خطأ."
  }
};

const tx = () => texts[language];

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(language === "ar" ? "ar-JO" : "en-US") : "";

// ---------- Helpers ----------

function handleError(error) {
  if (handleSessionError(error)) return;
  showToast(error.details?.[0]?.message || error.message || tx().error);
}

/** Runs an API change, shows "Saved." and reloads the current tab (and the numbers). */
async function change(path, method, body) {
  try {
    await api(path, { method, body });
    showToast(tx().saved);
  } catch (error) {
    handleError(error);
  }
  await loadTab(currentTab);
}

function button(text, className, onClick) {
  const b = el("button", className, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function statusPill(status) {
  return el("span", `status-pill ${status}`, tx().status[status] || status);
}

/** Fills a <table> with a header row and one row per item (cells = array of text or elements). */
function fillTable(table, headers, items, rowCells) {
  table.replaceChildren();

  const head = el("thead");
  const headRow = el("tr");
  headers.forEach((h) => headRow.appendChild(el("th", null, h)));
  head.appendChild(headRow);

  const body = el("tbody");
  if (!items.length) {
    const row = el("tr");
    const cell = el("td", null, tx().empty);
    cell.colSpan = headers.length;
    row.appendChild(cell);
    body.appendChild(row);
  }

  items.forEach((item) => {
    const row = el("tr");
    rowCells(item).forEach((content) => {
      const cell = el("td");
      if (content instanceof Node) cell.appendChild(content);
      else if (Array.isArray(content)) content.forEach((part) => part && cell.append(part));
      else cell.textContent = content ?? "";
      row.appendChild(cell);
    });
    body.appendChild(row);
  });

  table.append(head, body);
}

function fillCategorySelect(select, firstLabelKeepValue) {
  const keep = select.value;
  // Keep the first option ("All categories" / "No category"), rebuild the rest.
  while (select.options.length > 1) select.remove(1);
  categories.forEach((category) => select.add(new Option(category.name, category.id)));
  if (firstLabelKeepValue !== false) select.value = keep;
}

// ---------- Overview ----------

async function loadStats() {
  const { data } = await api("/admin/stats");
  const row = $("statsRow");
  row.replaceChildren();

  Object.entries(tx().stats).forEach(([key, label]) => {
    const box = el("article", "admin-stat");
    box.append(el("strong", null, data[key] ?? 0), el("span", null, label));
    row.appendChild(box);
  });
}

// ---------- Categories ----------

async function loadCategories() {
  const { data } = await api("/admin/categories");
  categories = data || [];
  fillCategorySelect($("skillCategoryFilter"));
  fillCategorySelect($("newSkillCategory"));
}

async function renderCategories() {
  await loadCategories();
  const t = tx();

  fillTable($("categoriesTable"), [t.col.name, t.col.skills, t.col.actions], categories, (category) => [
    category.name,
    String(category.skillCount),
    [
      button(t.edit, "shared-button-secondary", async () => {
        const name = await openTextDialog({ title: t.renameTitle, label: t.newName, value: category.name, minLength: 2, maxLength: 60 });
        if (name) change(`/admin/categories/${category.id}`, "PATCH", { name });
      }),
      button(t.delete, "shared-button-danger", () => {
        if (confirm(t.confirmDelete(category.name))) change(`/admin/categories/${category.id}`, "DELETE");
      })
    ]
  ]);
}

$("addCategoryForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("newCategoryName").value.trim();
  if (name.length < 2) return;
  $("newCategoryName").value = "";
  await change("/admin/categories", "POST", { name });
});

// ---------- Skills ----------

async function renderSkills(page = 1) {
  const t = tx();
  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if ($("skillStatus").value) params.set("status", $("skillStatus").value);
  if ($("skillSearch").value.trim()) params.set("q", $("skillSearch").value.trim());
  if ($("skillCategoryFilter").value) params.set("categoryId", $("skillCategoryFilter").value);

  const result = await api(`/admin/skills?${params}`);

  fillTable(
    $("skillsTable"),
    [t.col.name, t.col.category, t.col.status, t.col.addedBy, t.col.usedBy, t.col.actions],
    result.data || [],
    (skill) => {
      const status = [statusPill(skill.status)];
      if (skill.moderationSource) status.push(el("p", "person-meta", t.byModeration(skill.moderationSource)));
      if (skill.rejectionReason) status.push(el("p", "person-meta", skill.rejectionReason));

      const actions = [];
      if (skill.status !== "approved") {
        actions.push(button(t.approve, "shared-button-primary", () =>
          change(`/admin/skills/${skill.id}`, "PATCH", { status: "approved" })));
      }
      if (skill.status !== "rejected") {
        actions.push(button(t.reject, "shared-button-danger", async () => {
          const reason = await openTextDialog({ title: t.rejectTitle(skill.name), label: t.rejectLabel, minLength: 5, maxLength: 255 });
          if (reason) change(`/admin/skills/${skill.id}`, "PATCH", { status: "rejected", rejectionReason: reason });
        }));
      }
      actions.push(button(t.edit, "shared-button-secondary", async () => {
        const name = await openTextDialog({ title: t.renameTitle, label: t.newName, value: skill.name, minLength: 2, maxLength: 80 });
        if (name) change(`/admin/skills/${skill.id}`, "PATCH", { name });
      }));
      if (skill.usageCount === 0) {
        actions.push(button(t.delete, "shared-button-danger", () => {
          if (confirm(t.confirmDelete(skill.name))) change(`/admin/skills/${skill.id}`, "DELETE");
        }));
      }

      return [
        skill.name,
        skill.category?.name || t.none,
        status,
        skill.createdBy?.name || t.none,
        String(skill.usageCount),
        actions
      ];
    }
  );

  renderPager($("skillsPager"), result.meta, (p) => renderSkills(p).catch(handleError), language);
}

$("skillStatus").addEventListener("change", () => renderSkills().catch(handleError));
$("skillCategoryFilter").addEventListener("change", () => renderSkills().catch(handleError));
$("skillSearch").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => renderSkills().catch(handleError), 350);
});

$("addSkillForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("newSkillName").value.trim();
  if (name.length < 2) return;

  const body = { name };
  if ($("newSkillCategory").value) body.categoryId = Number($("newSkillCategory").value);

  $("newSkillName").value = "";
  await change("/admin/skills", "POST", body);
});

// ---------- Users ----------

async function renderUsers(page = 1) {
  const t = tx();
  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if ($("userSearch").value.trim()) params.set("q", $("userSearch").value.trim());
  if ($("userStatus").value) params.set("status", $("userStatus").value);

  const result = await api(`/admin/users?${params}`);

  fillTable(
    $("usersTable"),
    [t.col.name, t.col.email, t.col.role, t.col.status, t.col.city, t.col.rating, t.col.joined, t.col.actions],
    result.data || [],
    (user) => {
      const nameLink = el("a", null, user.name);
      nameLink.href = `user.html?id=${user.id}`;

      // Admins (including me) cannot be suspended from here.
      const actions = [];
      if (user.role !== "admin") {
        actions.push(user.status === "active"
          ? button(t.suspend, "shared-button-danger", () => {
            if (confirm(t.confirmSuspend(user.name))) change(`/admin/users/${user.id}`, "PATCH", { status: "suspended" });
          })
          : button(t.activate, "shared-button-primary", () =>
            change(`/admin/users/${user.id}`, "PATCH", { status: "active" })));
      }

      return [
        nameLink,
        user.email,
        user.role,
        statusPill(user.status),
        user.city || t.none,
        user.ratingCount ? `${Number(user.ratingAvg).toFixed(1)} (${user.ratingCount})` : t.none,
        formatDate(user.createdAt),
        actions
      ];
    }
  );

  renderPager($("usersPager"), result.meta, (p) => renderUsers(p).catch(handleError), language);
}

$("userStatus").addEventListener("change", () => renderUsers().catch(handleError));
$("userSearch").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => renderUsers().catch(handleError), 350);
});

// ---------- Reports ----------

async function renderReports(page = 1) {
  const t = tx();
  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if ($("reportStatus").value) params.set("status", $("reportStatus").value);

  const result = await api(`/admin/reports?${params}`);

  fillTable(
    $("reportsTable"),
    [t.col.report, t.col.reporter, t.col.reported, t.col.status, t.col.date, t.col.actions],
    result.data || [],
    (report) => {
      const reportCell = [el("p", null, report.reason)];
      if (report.message) {
        reportCell.push(el("p", "person-meta", t.messageLabel), el("p", "reported-message", report.message.body));
      }

      const reported = el("a", null, report.reportedUser?.name || "?");
      reported.href = `user.html?id=${report.reportedUser?.id}`;

      const actions = [];
      if (report.status === "open") {
        actions.push(
          button(t.resolve, "shared-button-primary", () =>
            change(`/admin/reports/${report.id}`, "PATCH", { status: "resolved" })),
          button(t.dismiss, "shared-button-secondary", () =>
            change(`/admin/reports/${report.id}`, "PATCH", { status: "dismissed" }))
        );
      }
      if (report.reportedUser?.status === "active") {
        actions.push(button(t.suspendUser, "shared-button-danger", () => {
          if (confirm(t.confirmSuspend(report.reportedUser.name))) {
            change(`/admin/users/${report.reportedUser.id}`, "PATCH", { status: "suspended" });
          }
        }));
      }

      return [
        reportCell,
        report.reporter?.name || "?",
        [reported, el("br"), statusPill(report.reportedUser?.status)],
        statusPill(report.status),
        formatDate(report.createdAt),
        actions
      ];
    }
  );

  renderPager($("reportsPager"), result.meta, (p) => renderReports(p).catch(handleError), language);
}

$("reportStatus").addEventListener("change", () => renderReports().catch(handleError));

// ---------- Tabs ----------

async function loadTab(tab) {
  currentTab = tab;

  document.querySelectorAll(".tab-button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".admin-panel").forEach((panel) => (panel.hidden = panel.dataset.panel !== tab));

  try {
    if (tab === "stats") await loadStats();
    if (tab === "categories") await renderCategories();
    if (tab === "skills") await renderSkills();
    if (tab === "users") await renderUsers();
    if (tab === "reports") await renderReports();
  } catch (error) {
    handleError(error);
  }
}

document.querySelectorAll(".tab-button").forEach((b) => {
  b.addEventListener("click", () => loadTab(b.dataset.tab));
});

// ---------- Language + start ----------

function setLanguage(value) {
  language = value;
  saveLanguage(value);
  applyLanguage(value);
  if (me) loadTab(currentTab);
}

$("languageSelect").addEventListener("change", (event) => setLanguage(event.target.value));

async function initializePage() {
  setLanguage(language);

  me = await startSession({ adminOnly: true });
  if (!me) return;

  try {
    await loadCategories();
  } catch (error) {
    handleError(error);
  }

  await loadTab("stats");
}

initializePage();
