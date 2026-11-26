function renderClaims() {
  const user = currentUser();
  if (user.role === "Admin") {
    renderAdminClaims();
    return;
  }
  const ownClaims = state.claims.filter(claim => claim.userId === user.id);
  const ownReports = state.items.filter(item => item.owner === user.id);
  const matches = getStudentMatches(user.id);
  const counts = { matches: matches.length, claims: ownClaims.length, reports: ownReports.length };
  document.getElementById("match-count").textContent = `(${counts.matches})`;
  document.getElementById("my-claims-count").textContent = `(${counts.claims})`;
  document.getElementById("my-reports-count").textContent = `(${counts.reports})`;
  document.querySelectorAll(".tab").forEach(tab => tab.classList.toggle("active", tab.dataset.tab === activeTab));
  const content = document.getElementById("claims-content");
  if (activeTab === "matches") {
    const submitted = ownClaims.map(claim => {
      if (claim.status !== "Approved") return "";
      const item = state.items.find(record => record.id === claim.itemId);
      return item ? `<article class="alert-card"><span class="alert-icon success">✓</span><div class="alert-copy"><h3>Item handover completed</h3><p>Your claim ${escapeHtml(claim.id)} for ${escapeHtml(item.name)} was approved. Arrange collection with MUBS Security.</p><time>${formatDate(claim.createdAt)}</time></div></article>` : "";
    }).join("");
    const matchCard = matches.map(({ found, lost }) => {
      const message = found.isOwner
        ? `Your found report may match lost report ${lost.id}.`
        : `A found ${found.name} at ${found.location} may match your lost report ${lost.id}.`;
      return `<article class="alert-card match"><span class="alert-icon">✧</span><div class="alert-copy"><h3>Match engine alert: potential match detected</h3><p>${escapeHtml(message)} ${found.isOwner ? "Your listing may help the owner of the lost report find their item." : "Review the details and submit a claim if you can verify ownership."}</p><time>${formatDate(found.date)}</time></div><div class="alert-actions"><button class="button outline mini" data-action="details" data-item="${escapeHtml(found.id)}">View item</button>${found.isOwner ? "" : `<button class="button mini" data-action="details" data-item="${escapeHtml(found.id)}">Claim</button>`}</div></article>`;
    }).join("");
    content.innerHTML = matchCard || submitted ? `<div class="alerts-list">${matchCard}${submitted}</div>` : '<div class="empty-message">No match alerts yet. We will show possible matches here when an item matching your open reports is found.</div>';
  } else if (activeTab === "claims") {
    const claims = user.role === "Admin" ? state.claims : ownClaims;
    content.innerHTML = claims.length ? `<div class="alerts-list">${claims.map(claim => {
      const item = state.items.find(record => record.id === claim.itemId);
      const claimant = users.find(record => record.id === claim.userId);
      const adminActions = (user.role === "Admin" && claim.status === "Pending")
        ? `<button class="button mini" data-action="approve" data-claim="${escapeHtml(claim.id)}">Approve handover</button><button class="button outline mini" data-action="reject" data-claim="${escapeHtml(claim.id)}">Reject</button>` : "";
      return `<article class="claim-row"><div><h3>${escapeHtml(item?.name || "Item")} <span class="muted">· ${escapeHtml(claim.id)}</span></h3><p>${escapeHtml(claimant?.name || "Student")} · ${escapeHtml(item?.id || "")} · Submitted ${formatDate(claim.createdAt)}</p>${user.role === "Admin" && claim.status === "Pending" ? `<p class="verification">Private verification detail: ${escapeHtml(claim.verification)}</p>` : ""}</div><div class="claim-actions"><span class="badge ${claim.status.toLowerCase()}">${escapeHtml(claim.status)}</span>${adminActions}</div></article>`;
    }).join("")}</div>` : '<div class="empty-message">No claims yet. Claim a found item if you can verify it belongs to you.</div>';
  } else {
    content.innerHTML = ownReports.length
      ? `<p class="report-review-notice">Reports marked “Pending Review” are private and will not appear in Browse until campus staff approve and publish them.</p><div class="item-grid">${ownReports.map(renderItemCard).join("")}</div>`
      : '<div class="empty-message">You have not submitted any lost or found reports yet.</div>';
  }
}

function renderAdminClaims() {
  const counts = {
    all: state.claims.length,
    Pending: state.claims.filter(claim => claim.status === "Pending").length,
    Approved: state.claims.filter(claim => claim.status === "Approved").length,
    Rejected: state.claims.filter(claim => claim.status === "Rejected").length
  };
  document.querySelectorAll("[data-claim-count]").forEach(element => {
    element.textContent = counts[element.dataset.claimCount];
  });
  document.querySelectorAll("[data-claim-filter]").forEach(button => {
    button.classList.toggle("active", button.dataset.claimFilter === adminClaimFilter);
    button.setAttribute("aria-pressed", String(button.dataset.claimFilter === adminClaimFilter));
  });

  const claims = state.claims
    .filter(claim => adminClaimFilter === "all" || claim.status === adminClaimFilter)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const content = document.getElementById("claims-content");
  content.innerHTML = claims.length ? `<div class="admin-claim-list">${claims.map(claim => {
    const item = state.items.find(record => record.id === claim.itemId);
    const claimant = users.find(record => record.id === claim.userId);
    const statusClass = claim.status.toLowerCase();
    const actionLabel = claim.status === "Pending" ? "Perform Verification" : "Inspect Determination";
    return `<article class="admin-claim-card">
      <div class="admin-claim-main">
        <div class="admin-claim-heading">
          <div class="admin-claim-title">
            <strong class="admin-claim-reference">Claim #${escapeHtml(claim.id)}</strong>
            <div class="admin-claim-item">
              <span>Item #${escapeHtml(item?.id || "Unavailable")}</span>
              <strong>${escapeHtml(item?.name || "Listing unavailable")}</strong>
            </div>
          </div>
          <span class="badge admin-status ${statusClass}">${escapeHtml(claim.status)}</span>
        </div>
        <div class="admin-claim-meta">
          <div class="admin-claim-meta-item">
            <span class="admin-claim-meta-label">Claimant</span>
            <strong>${escapeHtml(claimant?.name || "Student")}</strong>
            ${claimant?.detail ? `<small>Registration: ${escapeHtml(claimant.detail)}</small>` : ""}
          </div>
          <div class="admin-claim-meta-item">
            <span class="admin-claim-meta-label">Contact</span>
            <strong>${escapeHtml(claimant?.phone || "Not provided")}</strong>
          </div>
          <div class="admin-claim-meta-item">
            <span class="admin-claim-meta-label">Submitted</span>
            <strong>${formatDate(claim.createdAt)}</strong>
          </div>
        </div>
        <div class="admin-claim-answer">
          <div class="admin-claim-response">
            <span class="admin-claim-section-label">Claimant answer</span>
            <p>“${escapeHtml(claim.verification || "No verification response provided.")}”</p>
          </div>
          ${claim.adminNote ? `<div class="admin-determination"><span class="admin-claim-section-label">Admin note</span><p>${escapeHtml(claim.adminNote)}</p></div>` : ""}
        </div>
      </div>
      <button type="button" class="button dark admin-verify-button" data-action="review-claim" data-claim="${escapeHtml(claim.id)}">◎ &nbsp; ${actionLabel}</button>
    </article>`;
  }).join("")}</div>` : `<div class="empty-message">No ${adminClaimFilter === "all" ? "" : `${adminClaimFilter.toLowerCase()} `}claims to show.</div>`;
}

function openClaimReview(claimId) {
  if (currentUser().role !== "Admin") return;
  const claim = state.claims.find(record => record.id === claimId);
  if (!claim) {
    toast("This claim could not be found.");
    return;
  }
  const item = state.items.find(record => record.id === claim.itemId);
  const claimant = users.find(record => record.id === claim.userId);
  const isPending = claim.status === "Pending";
  const modal = document.getElementById("modal");
  modal.innerHTML = `<section class="modal claim-review-modal" role="dialog" aria-modal="true" aria-labelledby="claim-review-title">
    <p class="eyebrow">Screen 10 · Claims verification workflow</p>
    <h2 id="claim-review-title">${isPending ? "Perform Claim Verification" : "Claim Determination"}</h2>
    <p class="claim-review-subtitle">Claim #${escapeHtml(claim.id)} · ${escapeHtml(item?.name || "Item unavailable")} · ${escapeHtml(claimant?.name || "Student")}</p>
    <div class="verification-comparison">
      <section><h3>Claimant's Answer</h3><p>${escapeHtml(claim.verification || "No verification response provided.")}</p></section>
      <section class="sealed-note"><h3>Sealed Inspection Note</h3><p>${escapeHtml(item?.secret || "No private inspection note was recorded.")}</p></section>
    </div>
    ${isPending
      ? `<label class="auth-field claim-admin-note">Admin Note <textarea id="admin-review-note" rows="3" required minlength="5" placeholder="Record how you verified ownership or why the claim was rejected."></textarea></label>
        <div class="form-actions"><button type="button" class="button outline" data-action="close-modal">Cancel</button><button type="button" class="button outline" data-action="reject" data-claim="${escapeHtml(claim.id)}">Reject Claim</button><button type="button" class="button dark" data-action="approve" data-claim="${escapeHtml(claim.id)}">Approve Handover</button></div>`
      : `<div class="claim-review-saved-note"><strong>Admin Note:</strong> ${escapeHtml(claim.adminNote || "No determination note was recorded.")}</div>
        <div class="form-actions"><button type="button" class="button outline" data-action="close-modal">Close</button></div>`}
  </section>`;
  modal.hidden = false;
}

