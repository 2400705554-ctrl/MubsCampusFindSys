document.addEventListener("click", event => {
  const element = document.getElementById("toast");
  if (element?.classList.contains("show") && !element.contains(event.target)) hideToast();
}, true);
window.addEventListener("pagehide", hideToast);

document.addEventListener("click", async event => {
  const action = event.target.closest("[data-action]");
  const pageButton = event.target.closest("[data-page]");
  const navToggle = event.target.closest("#mobile-nav-toggle");
  const mobileSwitchAccount = event.target.closest("#mobile-switch-account");
  const notificationButton = event.target.closest("#notification-button");
  if (navToggle) {
    const willOpen = navToggle.getAttribute("aria-expanded") !== "true";
    closeHeaderMenus();
    document.querySelector(".site-header").classList.toggle("navigation-open", willOpen);
    navToggle.setAttribute("aria-expanded", String(willOpen));
    navToggle.setAttribute("aria-label", willOpen ? "Close navigation menu" : "Open navigation menu");
    return;
  }
  if (mobileSwitchAccount) {
    closeHeaderMenus();
    openAuthModal();
    return;
  }
  if (event.target.closest("#register-staff-account")) {
    openStaffRegistrationModal();
    return;
  }
  if (notificationButton) {
    const panel = document.getElementById("notification-panel");
    const willOpen = panel.hidden;
    closeHeaderMenus();
    panel.hidden = !willOpen;
    notificationButton.setAttribute("aria-expanded", String(!panel.hidden));
    return;
  }
  if (event.target.closest("#mark-notifications-read")) {
    markNotificationsRead(getNotifications(currentUser()).map(notification => notification.id));
    return;
  }
  const notificationEntry = event.target.closest("[data-notification-id]");
  if (notificationEntry) {
    const { notificationId, notificationType, itemId, claimId } = notificationEntry.dataset;
    closeHeaderMenus();
    if (notificationType === "item-review") {
      try {
        const opened = await openAdminReportFromNotification(itemId);
        markNotificationsRead([notificationId]);
        if (!opened) renderNotifications();
      } catch (error) {
        toast(error.message);
      }
    } else if (notificationType === "claim-review") {
      try {
        const opened = await openAdminClaimFromNotification(claimId);
        if (opened) markNotificationsRead([notificationId]);
      } catch (error) {
        toast(error.message);
      }
    } else if (notificationType === "report-published" ||
               notificationType === "report-taken" ||
               notificationType === "report-claim") {
      try {
        const opened = await openStudentReportFromNotification(itemId);
        if (opened) markNotificationsRead([notificationId]);
      } catch (error) {
        toast(error.message);
      }
    } else if (notificationType === "match" || notificationType === "admin-match") {
      try {
        const opened = await openMatchFromNotification(itemId);
        if (opened) markNotificationsRead([notificationId]);
      } catch (error) {
        toast(error.message);
      }
    } else {
      markNotificationsRead([notificationId]);
      activeTab = "claims";
      showPage("claims");
      renderClaims();
    }
    return;
  }
  if (pageButton) {
    if (pageButton.dataset.page === "admin-manage" && currentUser().role !== "Admin") {
      event.preventDefault();
      toast("Manage & Reports is available to staff accounts only.");
      return;
    }
    if (pageButton.dataset.adminTab) activeTab = pageButton.dataset.adminTab;
    if (pageButton.tagName === "A" && pageButton.getAttribute("href")) {
      const targetFile = new URL(pageButton.href).pathname.split("/").pop().toLowerCase();
      const currentFile = window.location.pathname.split("/").pop().toLowerCase();
      if (targetFile !== currentFile) {
        closeHeaderMenus();
        return;
      }
    }
    event.preventDefault();
    showPage(pageButton.dataset.page);
  }
  const rangeButton = event.target.closest("[data-admin-range]");
  if (rangeButton) {
    adminRange = rangeButton.dataset.adminRange;
    document.querySelectorAll("[data-admin-range]").forEach(button => button.classList.toggle("active", button === rangeButton));
    renderAdminDashboard();
  }
  const manageTab = event.target.closest("[data-manage-tab]");
  if (manageTab) {
    adminManageTab = manageTab.dataset.manageTab;
    renderAdminManage();
  }
  const manageFilter = event.target.closest("[data-manage-filter]");
  if (manageFilter) {
    adminManageFilter = manageFilter.dataset.manageFilter;
    renderAdminManage();
  }
  if (event.target.closest("#compile-audit")) {
    renderFr10Report();
    toast(`Recovery report compiled for ${getAuditPeriod().label}.`);
  }
  if (event.target.closest("#print-audit")) window.print();
  const claimFilter = event.target.closest("[data-claim-filter]");
  if (claimFilter) {
    adminClaimFilter = claimFilter.dataset.claimFilter;
    renderClaims();
  }
  const authTab = event.target.closest(".auth-tab");
  if (authTab) {
    const showRegistration = authTab.id === "auth-register-tab";
    document.getElementById("auth-signin-panel").hidden = showRegistration;
    document.getElementById("auth-register-panel").hidden = !showRegistration;
    document.getElementById("auth-signin-tab").classList.toggle("active", !showRegistration);
    document.getElementById("auth-register-tab").classList.toggle("active", showRegistration);
    document.getElementById("auth-signin-tab").setAttribute("aria-selected", String(!showRegistration));
    document.getElementById("auth-register-tab").setAttribute("aria-selected", String(showRegistration));
  }
  const tab = event.target.closest("[data-tab]");
  if (tab) { activeTab = tab.dataset.tab; renderClaims(); }
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    currentView = viewButton.dataset.view;
    document.querySelectorAll("[data-view]").forEach(button => button.classList.toggle("active", button === viewButton));
    renderDirectory();
  }
  const details = event.target.closest("[data-action='details']");
  if (details) {
    if (state.items.some(item => item.id === details.dataset.item)) {
      openItem(details.dataset.item);
    } else if (getStudentMatches(state.currentUser).some(match => match.found.id === details.dataset.item)) {
      try {
        await openMatchFromNotification(details.dataset.item);
      } catch (error) {
        toast(error.message);
      }
    }
  }
  const reviewItem = event.target.closest("[data-action='review-item']");
  if (reviewItem) openItemModeration(reviewItem.dataset.item);
  const reviewClaim = event.target.closest("[data-action='review-claim']");
  if (reviewClaim) openClaimReview(reviewClaim.dataset.claim);
  if (action?.dataset.action === "delete-listing") {
    if (currentUser().role !== "Admin") {
      toast("Only staff can delete campus listings.");
      return;
    }
    const item = state.items.find(record => record.id === action.dataset.item);
    if (!item || !window.confirm(`Delete listing ${item.id} (${item.name})? Related claims will also be removed.`)) return;
    try {
      await apiRequest("delete-item", { itemId: item.id });
      updateCountsAndViews();
      toast(`Listing ${item.id} and its related claims were deleted.`);
    } catch (error) {
      toast(error.message);
    }
  }
  if (action?.dataset.action === "toggle-suspension") {
    if (currentUser().role !== "Admin" || action.dataset.userId === state.currentUser) {
      toast("You cannot suspend your own account.");
      return;
    }
    const user = users.find(record => record.id === action.dataset.userId);
    if (!user) return;
    const suspended = state.suspendedUsers.includes(user.id);
    try {
      await apiRequest("toggle-user", { userId: user.id });
      renderAdminManage();
      toast(`${user.name}'s account ${suspended ? "access restored" : "suspended"}.`);
    } catch (error) {
      toast(error.message);
    }
  }
  if (action?.dataset.action === "close-modal" || (event.target === document.getElementById("modal") && !document.getElementById("modal").hidden)) {
    document.getElementById("modal").hidden = true;
  }
  if (action?.dataset.action === "approve" || action?.dataset.action === "reject") {
    if (currentUser().role !== "Admin") {
      toast("Only staff can make claim determinations.");
      return;
    }
    const claim = state.claims.find(record => record.id === action.dataset.claim);
    if (claim && claim.status === "Pending") {
      const adminNote = document.getElementById("admin-review-note")?.value.trim() || "";
      if (adminNote.length < 5) {
        toast("Add an admin note of at least five characters before deciding this claim.");
        return;
      }
      const status = action.dataset.action === "approve" ? "Approved" : "Rejected";
      try {
        await apiRequest("decide-claim", { claimId: claim.id, status, adminNote });
        document.getElementById("modal").hidden = true;
        updateCountsAndViews();
        toast(`Claim ${status.toLowerCase()} and determination saved.`);
      } catch (error) {
        toast(error.message);
      }
    }
  }
});

document.getElementById("account-button").addEventListener("click", () => {
  const menu = document.getElementById("account-menu");
  const willOpen = menu.hidden;
  closeHeaderMenus();
  menu.hidden = !willOpen;
  document.getElementById("account-button").setAttribute("aria-expanded", String(!menu.hidden));
});

document.getElementById("switch-account").addEventListener("click", () => {
  closeHeaderMenus();
  openAuthModal();
});

document.getElementById("sign-out").addEventListener("click", async () => {
  closeHeaderMenus();
  try {
    await apiRequest("logout");
    updateCountsAndViews();
    showPage("home");
    openAuthModal();
  } catch (error) {
    toast(error.message);
  }
});

document.addEventListener("click", event => {
  if (!event.target.closest(".account, .notifications, .site-header nav, #mobile-nav-toggle")) closeHeaderMenus();
});

document.getElementById("home-search").addEventListener("submit", event => {
  event.preventDefault();
  document.getElementById("search").value = document.getElementById("home-query").value;
  showPage("browse");
  renderDirectory();
});

["search", "category-filter", "type-filter"].forEach(id => {
  const element = document.getElementById(id);
  element.addEventListener(id === "search" ? "input" : "change", renderDirectory);
});
document.getElementById("location-filter").addEventListener("input", renderDirectory);
document.getElementById("admin-item-search").addEventListener("input", event => {
  adminManageSearch = event.target.value;
  renderAdminManage();
});


const locationList = document.createElement("datalist");
locationList.id = "campus-locations";
locationList.innerHTML = locations.map(location =>
  `<option value="${escapeHtml(location)}"></option>`
).join("");
document.body.append(locationList);

// Form handling and initialization
document.querySelectorAll('input[type="date"]').forEach(input => {
  const today = new Date();
  const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  input.max = localToday;
  input.value = localToday;
});

document.addEventListener("change", async event => {
  const input = event.target;
  if (input.matches("[data-admin-item-status]")) {
    if (currentUser().role !== "Admin") {
      toast("Only staff can update listing status.");
      renderAdminManage();
      return;
    }
    const item = state.items.find(record => record.id === input.dataset.adminItemStatus);
    if (!item) {
      toast("This listing could not be found.");
      renderAdminManage();
      return;
    }
    const allowedStatuses = item.type === "Found"
      ? ["Available", "Claim Pending", "Returned"]
      : ["Open", "Recovered"];
    if (!allowedStatuses.includes(input.value)) {
      toast("Choose a valid status for this listing.");
      renderAdminManage();
      return;
    }
    try {
      await apiRequest("update-item", { itemId: item.id, status: input.value });
      updateCountsAndViews();
      toast(`Listing ${item.id} status updated.`);
    } catch (error) {
      toast(error.message);
      renderAdminManage();
    }
  }
  if (input.matches('input[name="auth-role"]')) {
    const isStaff = input.value === "Admin" && input.checked;
    const identity = document.getElementById("auth-identity");
    const identityLabel = document.getElementById("auth-identity-label");
    document.querySelectorAll(".auth-role-option").forEach(option =>
      option.classList.toggle("active", option.contains(input) && input.checked)
    );
    document.querySelector(".auth-role-field").classList.toggle("staff-selected", isStaff);
    identityLabel.firstChild.textContent = isStaff ? "Staff / Admin Email" : "Registration Number or Email";
    identity.placeholder = isStaff ? "staff@mubs.ac.ug or admin@gmail.com" : "Registration number or student@mubs.ac.ug";
  }
  if (input.matches('input[type="file"]') && input.files?.[0]) {
    const file = input.files[0];
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
      input.value = "";
      toast("Choose an image smaller than 2 MB.");
      return;
    }
    const preview = input.parentElement.querySelector(".photo-preview");
    if (preview) {
      preview.src = URL.createObjectURL(file);
      preview.hidden = false;
    }
  }
});

document.getElementById("read-alerts").addEventListener("click", () => {
  markNotificationsRead(getNotifications(currentUser()).map(notification => notification.id));
  toast("You are all caught up.");
});
document.getElementById("generate-admin-report").addEventListener("click", downloadAdminReport);
document.getElementById("generate-manage-report").addEventListener("click", downloadFr10Report);
document.addEventListener("submit", async event => {
  const form = event.target;
  if (form.id === "item-moderation-form") {
    event.preventDefault();
    if (currentUser().role !== "Admin") {
      toast("Only staff can review item reports.");
      return;
    }
    const values = new FormData(form);
    const report = state.items.find(item => item.id === form.dataset.item);
    const collection = String(values.get("collection") || "").trim();
    const publish = event.submitter?.value === "true";
    if (publish && report?.type === "Lost" && !collection) {
      form.querySelector('[name="collection"]').focus();
      toast("Add a student pickup point before approving this lost report.");
      return;
    }
    try {
      await apiRequest("moderate-item", {
        itemId: form.dataset.item,
        category: String(values.get("category")),
        name: String(values.get("name")).trim(),
        colour: String(values.get("colour")).trim(),
        location: String(values.get("location")).trim(),
        date: String(values.get("date")),
        description: String(values.get("description")).trim(),
        secret: String(values.get("secret") || "").trim(),
        collection,
        imageMode: String(values.get("imageMode")),
        displayIcon: String(values.get("displayIcon")),
        publish
      });
      document.getElementById("modal").hidden = true;
      updateCountsAndViews();
      toast(event.submitter?.value === "true" ? "Listing saved and published." : "Edits saved; the report remains unpublished.");
    } catch (error) {
      toast(error.message);
    }
    return;
  }
  if (form.id === "auth-sign-in") {
    event.preventDefault();
    const values = new FormData(form);
    try {
      await apiRequest("login", {
        identity: String(values.get("identity")).trim(),
        role: String(values.get("auth-role")),
        password: String(values.get("password"))
      });
      updateCountsAndViews();
      document.getElementById("modal").hidden = true;
      toast(`Signed in as ${currentUser().name}.`);
    } catch (error) {
      toast(error.message);
    }
    return;
  }
  if (form.id === "auth-register") {
    event.preventDefault();
    const values = new FormData(form);
    const name = String(values.get("name")).trim();
    const detail = String(values.get("detail")).trim();
    const phone = String(values.get("phone")).trim();
    const email = String(values.get("email")).trim().toLowerCase();
    const registrationMatch = detail.match(/^(\d{2})\/U\/(\d+)(?:\/[a-z]+)?$/i);
    if (!email.endsWith("@mubs.ac.ug")) {
      toast("Registration requires a MUBS email address ending in @mubs.ac.ug.");
      return;
    }
    if (!registrationMatch) {
      toast("Enter a valid MUBS registration number, for example 24/U/05554, with an optional campus suffix such as /PS.");
      return;
    }
    const emailUsername = email.slice(0, -"@mubs.ac.ug".length);
    if (!/^\d+$/.test(emailUsername) ||
      !emailUsername.startsWith(registrationMatch[1]) ||
      !emailUsername.endsWith(registrationMatch[2])) {
      toast("Your MUBS email username must start with the year and end with the student number from your registration number.");
      return;
    }
    try {
      await apiRequest("register", {
        name, detail, phone, email,
        program: String(values.get("program")),
        password: String(values.get("password"))
      });
      updateCountsAndViews();
      document.getElementById("modal").hidden = true;
      toast(`Student account created for ${currentUser().name}.`);
    } catch (error) {
      toast(error.message);
    }
    return;
  }
  if (form.id === "staff-register") {
    event.preventDefault();
    if (currentUser().role !== "Admin") {
      toast("Only an existing admin can register staff accounts.");
      return;
    }
    const values = new FormData(form);
    const name = String(values.get("name")).trim();
    const detail = String(values.get("detail")).trim();
    const email = String(values.get("email")).trim().toLowerCase();
    const staffType = String(values.get("staffType"));
    if (!/^[^\s@]+@(?:mubs\.ac\.ug|gmail\.com)$/i.test(email)) {
      toast("Staff accounts require an @mubs.ac.ug or @gmail.com email address.");
      return;
    }
    if (staffType !== "Staff" && staffType !== "Administrator") {
      toast("Choose a valid staff account type.");
      return;
    }
    try {
      await apiRequest("register-staff", {
        name, detail, email, staffType,
        password: String(values.get("password"))
      });
      updateCountsAndViews();
      document.getElementById("modal").hidden = true;
      toast(`${staffType === "Staff" ? "Staff" : "Administrator"} account created for ${name}.`);
    } catch (error) {
      toast(error.message);
    }
    return;
  }
  if (form.id !== "claim-form") return;
  event.preventDefault();
  if (!state.currentUser) {
    document.getElementById("modal").hidden = true;
    openAuthModal();
    toast("Sign in before submitting a claim.");
    return;
  }
  const item = state.items.find(record => record.id === form.dataset.item);
  const verification = String(new FormData(form).get("verification") || "").trim();
  if (!item || verification.length < 5 || state.claims.some(claim => claim.itemId === item.id && claim.userId === state.currentUser)) {
    toast("This claim could not be submitted. Check the listing and your verification detail.");
    return;
  }
  try {
    await apiRequest("claim", { itemId: item.id, verification });
    document.getElementById("modal").hidden = true;
    updateCountsAndViews();
    toast("Claim submitted. MUBS Security will review it before handover.");
  } catch (error) {
    toast(error.message);
  }
});

window.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    document.getElementById("modal").hidden = true;
    closeHeaderMenus();
  }
});

// Theme and final startup
