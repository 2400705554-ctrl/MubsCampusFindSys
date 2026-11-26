function renderAdminManage() {
  const isAdmin = currentUser().role === "Admin";
  const counts = {
    all: state.items.length,
    Found: state.items.filter(item => item.type === "Found").length,
    Lost: state.items.filter(item => item.type === "Lost").length
  };
  document.getElementById("admin-user-count").textContent = users.length;
  document.getElementById("admin-item-count").textContent = counts.all;
  document.querySelectorAll("[data-manage-tab]").forEach(button => {
    const active = button.dataset.manageTab === adminManageTab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-manage-filter]").forEach(button => {
    button.classList.toggle("active", button.dataset.manageFilter === adminManageFilter);
    button.setAttribute("aria-pressed", String(button.dataset.manageFilter === adminManageFilter));
  });
  document.querySelectorAll(".manage-panel").forEach(panel => {
    panel.hidden = panel.id !== `manage-${adminManageTab}-panel`;
  });

  const searchQuery = adminManageSearch.trim().toLowerCase();
  const items = state.items.filter(item => {
    const typeMatches = adminManageFilter === "all" || item.type === adminManageFilter;
    if (!typeMatches) return false;
    if (!searchQuery) return true;
    const owner = users.find(user => user.id === item.owner);
    const searchable = [
      item.id,
      item.type,
      item.name,
      item.category,
      item.location,
      item.status,
      item.description,
      owner?.name,
      owner?.detail,
      owner?.email
    ].filter(Boolean).join(" ").toLowerCase();
    return searchable.includes(searchQuery);
  }).sort((a, b) => a.id.localeCompare(b.id));
  document.getElementById("admin-moderation-table").innerHTML = items.length ? `<table>
    <thead><tr><th>ID</th><th>Type</th><th>Item &amp; Category</th><th>Location</th><th>Reporter</th><th>Status</th><th>Moderation Actions</th></tr></thead>
    <tbody>${items.map(item => {
      const owner = users.find(user => user.id === item.owner);
      const statuses = item.type === "Found" ? ["Available", "Claim Pending", "Returned"] : ["Open", "Recovered"];
      if (!statuses.includes(item.status)) statuses.push(item.status);
      return `<tr>
        <td class="manage-record-id">${escapeHtml(item.id)}</td>
        <td><span class="manage-type-pill ${item.type.toLowerCase()}">${escapeHtml(item.type)}</span></td>
        <td><strong>${escapeHtml(item.name)}</strong> <span class="manage-category">(${escapeHtml(item.category)})</span></td>
        <td>${escapeHtml(item.location)}</td>
        <td>${escapeHtml(owner?.name || "Campus staff")}${item.type === "Lost" && owner ? ` (${escapeHtml(owner.detail)})` : ""}</td>
        <td>${item.published ? `<label class="sr-only" for="moderation-status-${escapeHtml(item.id)}">Status for ${escapeHtml(item.id)}</label><select id="moderation-status-${escapeHtml(item.id)}" class="manage-status-select" data-admin-item-status="${escapeHtml(item.id)}" ${isAdmin ? "" : "disabled"}>${statuses.map(status => `<option value="${escapeHtml(status)}" ${item.status === status ? "selected" : ""}>${escapeHtml(status)}</option>`).join("")}</select>` : '<span class="badge pending">Pending review</span>'}</td>
        <td class="moderation-actions"><button type="button" class="button mini dark" data-action="review-item" data-item="${escapeHtml(item.id)}" ${isAdmin ? "" : "disabled"}>${item.published ? "Edit listing" : "Review &amp; publish"}</button><button type="button" class="manage-delete-button" data-action="delete-listing" data-item="${escapeHtml(item.id)}" aria-label="Delete listing ${escapeHtml(item.id)}" ${isAdmin ? "": "disabled"}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15M9 4h6l1 3H8l1-3ZM6.5 7l1 13h9l1-13M10 10.5v6M14 10.5v6"/></svg></button></td>
      </tr>`;
    }).join("")}</tbody></table>` : `<div class="empty-message">${searchQuery ? "No listings match your search." : "No listings match this filter."}</div>`;

  document.getElementById("admin-users-table").innerHTML = `<table class="user-accounts-table">
    <colgroup><col class="user-name-column"><col class="user-role-column"><col class="user-contact-column"><col class="user-status-column"><col class="user-actions-column"></colgroup>
    <thead><tr><th>Name</th><th>Role</th><th>Registration / Email</th><th>Account Status</th><th>Account Actions</th></tr></thead>
    <tbody>${users.map(user => {
      const suspended = state.suspendedUsers.includes(user.id);
      const isCurrentUser = user.id === state.currentUser;
      const roleLabel = user.staffType === "Staff" ? "Staff / Security" : user.staffType === "Administrator" ? "Administrator" : user.role === "Admin" ? "Staff / Admin" : "Student";
      return `<tr><td class="user-name-cell"><strong>${escapeHtml(user.name)}</strong></td><td><span class="user-role-pill">${escapeHtml(roleLabel)}</span></td><td class="user-contact-cell">${escapeHtml(user.role === "Admin" ? user.email : user.detail)}<span class="manage-category">${escapeHtml(user.email)}</span></td>
        <td><span class="account-status ${suspended ? "suspended" : "active"}">${suspended ? "Suspended" : "Active"}</span></td>
        <td><button type="button" class="account-action-button" data-action="toggle-suspension" data-user-id="${escapeHtml(user.id)}" ${!isAdmin || isCurrentUser ? "disabled" : ""}>${suspended ? "Restore Access" : "Suspend Account"}</button></td></tr>`;
    }).join("")}</tbody></table>`;

  renderFr10Report();
}

function openItemModeration(itemId) {
  if (currentUser().role !== "Admin") {
    toast("Only staff can review item reports.");
    return;
  }
  const item = state.items.find(record => record.id === itemId);
  if (!item) {
    toast("This report could not be found.");
    return;
  }
  const original = item.originalSubmission || {};
  const originalImage = original.image
    ? `<img class="detail-photo" src="${escapeHtml(original.image)}" alt="Photo originally submitted by the student">`
    : '<p>No original photo was submitted.</p>';
  const iconOptions = [
    ["📱", "Phone"], ["💻", "Laptop"], ["🪪", "ID card"], ["👛", "Wallet"],
    ["🔑", "Keys"], ["🎒", "Bag"], ["📚", "Books"], ["📦", "Package"],
    ["🔷", "Blue diamond"], ["⭐", "Star"], ["●", "Circle"], ["◆", "Diamond"]
  ];
  const selectedIcon = item.emoji || (icons[item.category] || icons.Other)[0];
  const collectionLabel = item.type === "Lost" ? "Student pickup / collection point" : "Current item collection point";
  const collectionHint = item.type === "Lost"
    ? "Required before approving this lost report. The student will see where to pick it up."
    : "Where the found item is being held for collection.";
  const modal = document.getElementById("modal");
  modal.innerHTML = `<section class="modal item-moderation-modal" role="dialog" aria-modal="true" aria-labelledby="item-moderation-title">
    <p class="eyebrow">Staff moderation · ${escapeHtml(item.id)} · ${escapeHtml(item.type)} report</p>
    <h2 id="item-moderation-title">${item.published ? "Edit published listing" : "Review student submission"}</h2>
    <p class="claim-review-subtitle">The original submission below is retained unchanged for staff, even after edits.</p>
    <details class="original-submission" open>
      <summary>Original student submission · ${escapeHtml(original.submittedAt || "Submission copy")}</summary>
      <div class="original-submission-fields">
        <p><strong>Category:</strong> ${escapeHtml(original.category || item.category)} · <strong>Title:</strong> ${escapeHtml(original.name || item.name)}</p>
        <p><strong>Colour:</strong> ${escapeHtml(original.colour || item.colour)} · <strong>Date:</strong> ${escapeHtml(original.date || item.date)}</p>
        <p><strong>Location:</strong> ${escapeHtml(original.location || item.location)}</p>
        <p><strong>Description:</strong> ${escapeHtml(original.description || item.description)}</p>
        <p><strong>Private verification detail:</strong> ${escapeHtml(original.secret || "Not provided")}</p>
        <p><strong>Collection point:</strong> ${escapeHtml(original.collection || "Not provided")}</p>
        ${originalImage}
      </div>
    </details>
    <form id="item-moderation-form" data-item="${escapeHtml(item.id)}">
      <div class="moderation-section-heading"><span>PUBLIC LISTING</span><p>Edit what students will see after approval. Changes do not alter the original submission above.</p></div>
      <div class="form-grid moderation-edit-fields">
        <label>Category<select name="category" required>${["Phone", "Laptop", "ID Card", "Wallet", "Keys", "Bag", "Books & Stationery", "Other"].map(category => `<option ${item.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}</select></label>
        <label>Item name<input name="name" required maxlength="160" value="${escapeHtml(item.name)}"></label>
        <label>Colour<input name="colour" required maxlength="100" value="${escapeHtml(item.colour)}"></label>
        <label>Report date<input name="date" type="date" required max="${new Date().toISOString().slice(0, 10)}" value="${escapeHtml(item.date)}"></label>
        <label class="wide">Location<input name="location" required maxlength="190" value="${escapeHtml(item.location)}"></label>
        <label class="wide">Description<textarea name="description" rows="3" required maxlength="5000">${escapeHtml(item.description)}</textarea></label>
        <label class="wide">Private verification detail<textarea name="secret" rows="2" maxlength="5000">${escapeHtml(item.secret || "")}</textarea></label>
        <label class="wide">${collectionLabel}<input name="collection" maxlength="190" ${item.type === "Found" ? "required" : ""} value="${escapeHtml(item.collection || "")}"><small>${collectionHint}</small></label>
        <label>Public image representation<select name="imageMode"><option value="photo" ${item.imageMode !== "icon" ? "selected" : ""}>Use original photo</option><option value="icon" ${item.imageMode === "icon" ? "selected" : ""}>Use an icon / symbol</option></select></label>
        <label>Icon / symbol<select name="displayIcon">${iconOptions.map(([icon, label]) => `<option value="${escapeHtml(icon)}" ${selectedIcon === icon ? "selected" : ""}>${escapeHtml(icon)} ${escapeHtml(label)}</option>`).join("")}</select></label>
        ${item.image ? `<div class="wide"><span class="manage-category">Photo available to staff (the submitted original is preserved).</span><img class="detail-photo" src="${escapeHtml(item.image)}" alt="Submitted item photo"></div>` : '<p class="wide manage-category">No photo was submitted; choose an icon / symbol to represent this item.</p>'}
      </div>
      <div class="form-actions"><button type="button" class="button outline" data-action="close-modal">Cancel</button><button class="button outline" type="submit" name="publish" value="${item.published ? "true" : "false"}">Save edits</button><button class="button dark" type="submit" name="publish" value="true">${item.published ? "Save &amp; keep published" : "Save &amp; publish listing"}</button></div>
    </form>
  </section>`;
  modal.hidden = false;
}

function getAuditPeriod() {
  const selected = document.getElementById("audit-period").value;
  const today = new Date();
  const todayText = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  if (selected === "past-30-days") {
    const start = new Date(today);
    start.setDate(start.getDate() - 29);
    return {
      label: "Past 30 Days",
      start: new Date(start.getTime() - start.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
      end: todayText
    };
  }
  const periods = {
    "semester-1": { label: "Semester 1 2026/2027", start: "2026-08-01", end: "2027-01-31" },
    "semester-2": { label: "Semester 2 2025/2026", start: "2026-02-01", end: "2026-07-31" },
    "academic-year": { label: "Annual Academic Year 2025/2026", start: "2025-08-01", end: "2026-07-31" }
  };
  return periods[selected] || periods["semester-1"];
}

function getAuditData() {
  const period = getAuditPeriod();
  const items = state.items.filter(item => item.date >= period.start && item.date <= period.end);
  const itemIds = new Set(items.map(item => item.id));
  const claims = state.claims.filter(claim =>
    itemIds.has(claim.itemId) && claim.createdAt >= period.start && claim.createdAt <= period.end
  );
  const recoveredItemIds = new Set();
  items.filter(item => item.type === "Found" && (item.status === "Returned" || item.status === "Recovered"))
    .forEach(foundItem => {
      recoveredItemIds.add(foundItem.id);
      claims.filter(claim => claim.itemId === foundItem.id && claim.status === "Approved").forEach(claim => {
        items.filter(item =>
          item.type === "Lost" &&
          item.owner === claim.userId &&
          item.category === foundItem.category &&
          item.location === foundItem.location &&
          item.date === foundItem.date
        ).forEach(item => recoveredItemIds.add(item.id));
      });
    });
  const categories = [...new Set([...["Laptop", "Phone", "ID Card", "Wallet", "Keys"], ...items.map(item => item.category)])];
  const breakdown = categories.map(category => {
    const categoryItems = items.filter(item => item.category === category);
    const categoryItemIds = new Set(categoryItems.map(item => item.id));
    return {
      category,
      found: categoryItems.filter(item => item.type === "Found").length,
      lost: categoryItems.filter(item => item.type === "Lost").length,
      claims: claims.filter(claim => categoryItemIds.has(claim.itemId)).length,
      recovered: categoryItems.filter(item => recoveredItemIds.has(item.id)).length
    };
  }).filter(row => row.found || row.lost || row.claims || row.recovered);
  const recovered = recoveredItemIds.size;
  const durations = claims.filter(claim => claim.status === "Approved" && claim.resolvedAt)
    .map(claim => Math.max(0, Math.round((new Date(`${claim.resolvedAt}T12:00:00`) - new Date(`${claim.createdAt}T12:00:00`)) / 86400000)));
  const average = durations.length
    ? (durations.reduce((sum, days) => sum + days, 0) / durations.length).toFixed(1)
    : "—";
  return { ...period, items, claims, breakdown, recovered, average };
}

function renderFr10Report() {
  const audit = document.getElementById("recovery-audit");
  if (!audit) return;
  const { label, items, claims, breakdown, recovered, average } = getAuditData();
  const found = items.filter(item => item.type === "Found").length;
  const lost = items.filter(item => item.type === "Lost").length;
  const rate = items.length ? Math.round((recovered / items.length) * 100) : 0;
  const user = currentUser();
  const compiledDate = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
  audit.innerHTML = `
    <header class="audit-header">
      <div><p class="audit-institution">Makerere University Business School</p><h2>CampusFind Lost &amp; Found Recovery Audit</h2><p>Office of the Dean of Students · Security Division · Period: ${escapeHtml(label)}</p></div>
      <button type="button" class="button outline audit-print" id="print-audit"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7zM17 11h.01"/></svg> Print Audit</button>
    </header>
    <section class="audit-metrics" aria-label="Recovery summary">
      <article><span>Total Reported</span><strong>${items.length}</strong><small>${lost} lost / ${found} found</small></article>
      <article><span>Reunited / Recovered</span><strong>${recovered}</strong><small>Successfully handed over</small></article>
      <article><span>Recovery Rate</span><strong>${rate}%</strong><small>Verification compliance</small></article>
      <article><span>Avg Handover Duration</span><strong>${escapeHtml(average)} <small>Days</small></strong><small>Report to release</small></article>
    </section>
    <section class="audit-breakdown">
      <h3>Item Category Performance Breakdown</h3>
      <div class="manage-table-wrap"><table class="audit-breakdown-table">
        <thead><tr><th>Category</th><th>Reported Found</th><th>Reported Lost</th><th>Total Claims</th><th>Recovered</th></tr></thead>
        <tbody>${breakdown.length ? breakdown.map(row => `<tr><td><strong>${escapeHtml(row.category)}</strong></td><td>${row.found}</td><td>${row.lost}</td><td>${row.claims}</td><td class="audit-recovered-count">${row.recovered}</td></tr>`).join("") : '<tr><td colspan="5" class="audit-empty">No reports were recorded for this period.</td></tr>'}</tbody>
      </table></div>
    </section>
    <footer class="audit-footer">
      <div><strong>Compiled by: ${escapeHtml(user.name)}</strong><span>MUBS Security Division &amp; Student Affairs</span><small>Date: ${compiledDate}</small></div>
      <div class="audit-seal"><strong>MUBS Campus Security &amp; Affairs</strong><span>Official Electronic System Seal</span><small>Verified &amp; Audited</small></div>
    </footer>`;
}

function downloadFr10Report() {
  if (currentUser().role !== "Admin") {
    toast("Only staff can generate the official FR10 report.");
    return;
  }
  const { label, items, claims, recovered } = getAuditData();
  const rows = [
    ["MUBS CAMPUSFIND · FR10 OFFICIAL RECOVERY AUDIT"],
    ["Generated", new Date().toLocaleString()],
    ["Period", label],
    ["Total campus reports", items.length],
    ["Found items", items.filter(item => item.type === "Found").length],
    ["Lost reports", items.filter(item => item.type === "Lost").length],
    ["Recovered items", recovered],
    ["Claims pending", claims.filter(claim => claim.status === "Pending").length],
    ["Claims approved", claims.filter(claim => claim.status === "Approved").length],
    ["Claims rejected", claims.filter(claim => claim.status === "Rejected").length],
    [],
    ["Report ID", "Type", "Item", "Category", "Location", "Reporter", "Status", "Date"]
  ];
  items.slice().sort((a, b) => a.id.localeCompare(b.id)).forEach(item => {
    const reporter = users.find(user => user.id === item.owner);
    rows.push([item.id, item.type, item.name, item.category, item.location, reporter?.name || "Campus staff", item.status, item.date]);
  });
  rows.push([], ["Claim ID", "Item ID", "Claimant", "Status", "Submitted", "Resolved", "Admin Note"]);
  claims.slice().sort((a, b) => a.id.localeCompare(b.id)).forEach(claim => {
    const claimant = users.find(user => user.id === claim.userId);
    rows.push([claim.id, claim.itemId, claimant?.name || "Student", claim.status, claim.createdAt, claim.resolvedAt || "", claim.adminNote || ""]);
  });
  const csv = rows.map(row => row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `campusfind-FR10-recovery-audit-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

// Item directory and home page rendering
