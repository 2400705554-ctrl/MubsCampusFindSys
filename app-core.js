// Theme, campus locations, and application state
const THEME_STORAGE_KEY = "campusFindTheme";
const users = [];

const locations = [
  "Main Gate Entrance — Entire Pitch",
  "Small Gate",
  "Main Building — Administrative Centre | Library Parking Lot",
  "ADB Building",
  "Entrepreneurship Innovation Center",
  "Block 1 — Bursar & Procurement Office",
  "Block 2 — Study Room",
  "Main Mosque",
  "Main Library",
  "Block 5 — Registrar's Office",
  "Block 3 & Block 4 — Classrooms",
  "Block 6",
  "Block 7 & Block 8 — Classrooms",
  "Block 10",
  "St. Charles Lwanga Catholic Chapel",
  "Balin Girls Hall",
  "Block 12",
  "Restaurant and Canteen Area",
  "Admin Parking Lot",
  "ADB Parking Lot",
  "Faculty of Commerce (FOC)",
  "MUBS Security Central Post",
  "Sports Grounds",
  "Other campus location"
];

const legacyLocationNames = {
  "Main Gate": "Main Gate Entrance — Entire Pitch",
  "Small Gate Area (Shortman)": "Small Gate",
  "Main Library (Ground & Upper)": "Main Library",
  "ADB Building (Lecture Theatres)": "ADB Building",
  "Dining Hall & Student Centre": "Restaurant and Canteen Area"
};

function normalizeLocation(location) {
  return legacyLocationNames[location] || location;
}

let csrfToken = "";
let state = {
  currentUser: null,
  suspendedUsers: [],
  readNotifications: [],
  items: [],
  categorySummary: [],
  claims: [],
  pendingReports: null,
  pendingClaims: null,
  pendingMatches: null,
  studentPublications: null,
  studentClaimNotifications: null,
  studentMatches: null
};
let activeTab = "matches";
let adminClaimFilter = "all";
let adminManageTab = "posts";
let adminManageFilter = "all";
let adminManageSearch = "";
let currentView = "grid";
let adminRange = "semester";
let adminReviewRefreshTimer = null;
let adminReviewPollErrorNotified = false;
let studentPublicationRefreshTimer = null;
let studentPublicationPollErrorNotified = false;
let listingStatusRefreshTimer = null;
let listingStatusPollErrorNotified = false;
let renderedRole = currentUser().role;
let toastTimer;
const icons = { Phone: ["📱", "phone"], Laptop: ["💻", "laptop"], "ID Card": ["🪪", "id-card"], Wallet: ["👛", "wallet"], Keys: ["🔑", "keys"], Bag: ["🎒", "bag"], "Books & Stationery": ["📚", ""], Other: ["📦", ""] };

// HTML escaping and API helpers
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

async function apiRequest(action, data = {}) {
  const response = await fetch(`api.php?action=${encodeURIComponent(action)}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "The request could not be completed.");
  applyServerState(result);
  return result;
}

function loadReadNotifications(userId) {
  if (!userId) return [];
  try {
    const saved = localStorage.getItem(`campusFindReadNotifications:${userId}`);
    const parsed = saved ? JSON.parse(saved) : [];
    if (!Array.isArray(parsed)) throw new Error("Stored notification state is invalid.");
    return parsed.filter(notificationId => typeof notificationId === "string");
  } catch (error) {
    console.error("Could not load saved notification state.", error);
    return [];
  }
}

function applyServerState(result) {
  csrfToken = result.csrfToken || csrfToken;
  const nextUserId = result.user?.id || null;
  const accountChanged = state.currentUser !== nextUserId;
  state.currentUser = nextUserId;
  if (accountChanged) {
    state.readNotifications = loadReadNotifications(state.currentUser);
    state.studentPublications = null;
    state.studentClaimNotifications = null;
    state.studentMatches = null;
  }
  state.items = Array.isArray(result.items) ? result.items : [];
  state.categorySummary = Array.isArray(result.categorySummary) ? result.categorySummary : [];
  state.claims = Array.isArray(result.claims) ? result.claims : [];
  state.pendingReports = null;
  state.pendingClaims = null;
  state.pendingMatches = null;
  state.suspendedUsers = Array.isArray(result.suspendedUsers) ? result.suspendedUsers : [];
  users.splice(0, users.length, ...(Array.isArray(result.users) ? result.users : []));
}
function toast(message) {
  const element = document.getElementById("toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 30000);
}

function hideToast() {
  const element = document.getElementById("toast");
  if (!element) return;
  element.classList.remove("show");
  clearTimeout(toastTimer);
  toastTimer = null;
}

function currentUser() {
  return users.find(user => user.id === state.currentUser) || {
    id: "",
    name: "Guest",
    detail: "Sign in to CampusFind",
    email: "",
    role: "Student"
  };
}

function formatDate(value) {
  if (!value) return "Date not set";
  return new Date(`${value}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function getPotentialMatches(userId) {
  const lostItems = state.items.filter(item => item.published && item.type === "Lost" && item.status === "Open");
  return state.items.filter(found => found.published && found.type === "Found" &&
    found.status !== "Returned" && found.status !== "Recovered")
    .flatMap(found => lostItems.filter(lost => {
      if ((lost.owner !== userId && found.owner !== userId) || lost.owner === found.owner ||
          lost.category !== found.category || lost.location !== found.location) return false;
      const words = lost.name.toLowerCase().split(/\W+/).filter(word => word.length > 3);
      return words.some(word => found.name.toLowerCase().includes(word));
    }).map(lost => ({ found, lost })));
}

function getStudentMatches(userId) {
  if (userId === state.currentUser && Array.isArray(state.studentMatches)) {
    return state.studentMatches.map(match => ({
      found: { id: match.foundId, name: match.foundName, location: match.location, date: match.date, isOwner: match.isFoundOwner },
      lost: { id: match.lostId, name: match.lostName }
    }));
  }
  return getPotentialMatches(userId).map(({ found, lost }) => ({
    found: { ...found, isOwner: found.owner === userId },
    lost
  }));
}

// Notifications and polling
function showPage(name) {
  if (name === "claims" && !currentUser().id) {
    toast("Register or sign in to access claims and alerts.");
    name = "home";
  }
  const pageFiles = {
    home: "overview.html",
    browse: "browse.html",
    lost: "report-lost.html",
    found: "report-found.html",
    claims: "claims.html",
    "admin-dashboard": "admin-dashboard.html",
    "admin-manage": "admin-manage.html"
  };
  const targetFile = pageFiles[name];
  const currentFile = window.location.pathname.split("/").pop().toLowerCase();
  if (targetFile && currentFile !== targetFile) {
    window.location.href = targetFile;
    return;
  }
  document.querySelectorAll(".page").forEach(page => page.classList.toggle("active", page.id === name));
  document.querySelectorAll(".nav-link").forEach(link => link.classList.toggle("active", link.dataset.page === name));
  try {
    sessionStorage.setItem("campusFindCurrentPage", name);
  } catch (error) {
    console.error("Could not save the current CampusFind page.", error);
  }
  closeHeaderMenus();
  window.scrollTo(0, 0);
  if (name === "claims") {
    if (currentUser().role === "Admin") activeTab = "claims";
    renderClaims();
  }
}

function closeHeaderMenus() {
  document.getElementById("account-menu").hidden = true;
  document.getElementById("account-button").setAttribute("aria-expanded", "false");
  document.getElementById("notification-panel").hidden = true;
  document.getElementById("notification-button").setAttribute("aria-expanded", "false");
  document.querySelector(".site-header").classList.remove("navigation-open");
  const navToggle = document.getElementById("mobile-nav-toggle");
  navToggle.setAttribute("aria-expanded", "false");
  navToggle.setAttribute("aria-label", "Open navigation menu");
}

function fillUserDetails() {
  const user = currentUser();
  const isAdmin = user.role === "Admin";
  const isGuest = !user.id;
  document.body.dataset.role = isAdmin ? "admin" : "student";
  document.getElementById("user-avatar").textContent = user.name.charAt(0);
  document.getElementById("account-role").textContent = user.staffType === "Staff" ? "Staff / Security" : user.staffType === "Administrator" ? "Administrator" : isAdmin ? "Staff / Admin" : "Student";
  document.getElementById("student-nav").hidden = isAdmin;
  const claimsLink = document.querySelector('#student-nav [data-page="claims"]');
  if (claimsLink) claimsLink.hidden = isGuest;
  document.getElementById("admin-nav").hidden = !isAdmin;
  document.getElementById("account-name").textContent = user.name;
  document.getElementById("account-email").textContent = user.email;
  document.getElementById("account-affiliation").textContent = isAdmin
    ? `${user.staffType || "Staff"} account · Makerere University Business School`
    : `Programme: ${user.program || "Not provided"}`;
  document.getElementById("activity-owner").textContent = `Account: ${user.name} · ${user.detail}`;
  document.getElementById("claims-eyebrow").textContent = isAdmin ? "Screen 10 · Claims Verification Workflow" : "Student dashboard";
  document.getElementById("claims-title").textContent = isAdmin ? "Claim Review & Ownership Verification" : "Notifications & My Claims";
  document.getElementById("claims-description").textContent = isAdmin
    ? "Examine claimant’s answers against sealed inspection notes before releasing found property."
    : "Match alerts and status updates for your ownership claims.";
  document.querySelector(".admin-back-link").hidden = !isAdmin;
  document.getElementById("read-alerts").hidden = isAdmin;
  document.querySelector('[data-tab="matches"]').hidden = isAdmin;
  document.querySelector('[data-tab="lost"]').hidden = isAdmin;
  document.getElementById("admin-claim-filters").hidden = !isAdmin;
  document.querySelector('[data-tab="claims"] span').textContent = isAdmin ? " · All" : "";
  if (isAdmin) activeTab = "claims";
  document.querySelectorAll(".form-user-name").forEach(element => element.textContent = user.name);
  document.querySelectorAll(".form-user-detail").forEach(element => element.textContent = user.detail);
  document.querySelectorAll(".form-user-phone").forEach(element => element.textContent = user.phone || "Not provided");
  document.querySelectorAll(".report-form").forEach(form => {
    form.noValidate = isGuest;
    let notice = form.querySelector(".guest-report-notice");
    if (isGuest && !notice) {
      notice = document.createElement("div");
      notice.className = "info-strip guest-report-notice";
      notice.textContent = "Guest preview: Register or sign in before submitting this report.";
      const infoStrip = form.querySelector(".info-strip");
      if (infoStrip) infoStrip.before(notice);
      else form.prepend(notice);
    } else if (!isGuest && notice) {
      notice.remove();
    }
  });
}

// Admin dashboard and management
function updateCountsAndViews() {
  const role = currentUser().role;
  if (role !== renderedRole) {
    showPage(role === "Admin" ? "admin-dashboard" : "home");
    renderedRole = role;
  }
  fillUserDetails();
  renderHome();
  renderItems();
  renderClaims();
  renderAdminDashboard();
  renderAdminManage();
  renderNotifications();
  if (listingStatusRefreshTimer === null) {
    refreshListingStatuses();
    listingStatusRefreshTimer = setInterval(refreshListingStatuses, 30000);
  }
  if (role === "Admin") {
    if (adminReviewRefreshTimer === null) {
      refreshAdminReviewQueue();
      adminReviewRefreshTimer = setInterval(refreshAdminReviewQueue, 30000);
    }
  } else if (adminReviewRefreshTimer !== null) {
    clearInterval(adminReviewRefreshTimer);
    adminReviewRefreshTimer = null;
    state.pendingReports = null;
    state.pendingClaims = null;
    state.pendingMatches = null;
  }
  if (role === "Student" && currentUser().id) {
    if (studentPublicationRefreshTimer === null) {
      refreshStudentNotificationQueue();
      studentPublicationRefreshTimer = setInterval(refreshStudentNotificationQueue, 30000);
    }
  } else if (studentPublicationRefreshTimer !== null) {
    clearInterval(studentPublicationRefreshTimer);
    studentPublicationRefreshTimer = null;
    state.studentPublications = null;
    state.studentClaimNotifications = null;
    state.studentMatches = null;
  }
}

// Modals and account actions
