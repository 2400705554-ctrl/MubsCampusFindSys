function renderHome() {
  const user = currentUser();
  const match = getStudentMatches(user.id)[0];
  const matchBanner = document.getElementById("home-match");
  matchBanner.hidden = !match;
  if (match) {
    const message = match.found.isOwner
      ? `Your found report “${match.found.name}” may match lost report ${match.lost.id}.`
      : `A found ${match.found.name} at ${match.found.location} may match your lost report ${match.lost.id}.`;
    matchBanner.innerHTML = `<div><strong>Notification engine: potential item match detected</strong><p>${escapeHtml(message)}</p></div><button class="button mini" data-page="claims">Review potential match</button>`;
  }
  const ownLost = state.items.filter(item => item.type === "Lost" && item.owner === user.id);
  const ownClaims = state.claims.filter(claim => claim.userId === user.id);
  document.getElementById("lost-count").textContent = ownLost.filter(item => item.status === "Open").length;
  document.getElementById("claim-count").textContent = ownClaims.filter(claim => claim.status === "Pending").length;
  document.getElementById("recovered-count").textContent = ownClaims.filter(claim => claim.status === "Approved").length;
  renderCategorySummary("student-category-summary");
}

function renderCategorySummary(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const categoryForType = type => state.categorySummary.filter(row => row.type === type);
  const topCategories = type => {
    const rows = categoryForType(type);
    if (!rows.length) return "No published reports yet";
    const topCount = Math.max(...rows.map(row => row.count));
    return rows.filter(row => row.count === topCount)
      .map(row => `${escapeHtml(row.category)} (${row.count})`)
      .join(", ");
  };
  container.innerHTML = `<article><span>Most reported lost</span><strong>${topCategories("Lost")}</strong></article>
    <article><span>Most reported found</span><strong>${topCategories("Found")}</strong></article>`;
}

// Claims and ownership verification
