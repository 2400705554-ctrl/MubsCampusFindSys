function getAdminPeriod() {
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  const startDate = new Date(now);
  if (adminRange === "30days") {
    startDate.setDate(startDate.getDate() - 29);
  } else {
    startDate.setMonth(8, 1);
    if (now.getMonth() < 8) startDate.setFullYear(startDate.getFullYear() - 1);
  }
  return { start: startDate.toISOString().slice(0, 10), end };
}

function getAdminPeriodData() {
  const period = getAdminPeriod();
  const items = state.items.filter(item => item.date >= period.start && item.date <= period.end);
  const claims = state.claims.filter(claim => claim.createdAt >= period.start && claim.createdAt <= period.end);
  return { ...period, items, claims };
}

function renderAdminDashboard() {
  const { items, claims } = getAdminPeriodData();
  const total = items.length;
  const recovered = items.filter(item => item.status === "Returned").length;
  const pendingClaims = claims.filter(claim => claim.status === "Pending");
  const rate = total ? Math.round((recovered / total) * 100) : 0;
  const durations = claims.filter(claim => claim.status === "Approved" && claim.resolvedAt)
    .map(claim => Math.max(0, Math.round((new Date(`${claim.resolvedAt}T12:00:00`) - new Date(`${claim.createdAt}T12:00:00`)) / 86400000)));
  const avgDuration = durations.length ? (durations.reduce((sum, days) => sum + days, 0) / durations.length).toFixed(1) : "—";
  const user = currentUser();
  const office = user.id === "dean" ? "Office of the Dean of Students (Block A Room 12)" : "MUBS Security Office";

  document.getElementById("admin-welcome").textContent = `Logged in as ${user.name} · ${office}`;
  document.getElementById("admin-recovery-rate").textContent = `${rate}%`;
  document.getElementById("admin-recovery-detail").textContent = `${recovered} ${recovered === 1 ? "item" : "items"} recovered from ${total} total reports`;
  document.getElementById("admin-pending-claims").textContent = pendingClaims.length;
  document.getElementById("admin-recovery-time").textContent = avgDuration;
  document.getElementById("admin-repository-count").textContent = total;
  document.getElementById("admin-repository-detail").textContent = `${items.filter(item => item.type === "Found").length} found · ${items.filter(item => item.type === "Lost").length} lost reports`;
  renderCategorySummary("admin-category-summary");

  const pendingList = document.getElementById("admin-pending-list");
  pendingList.innerHTML = pendingClaims.length ? pendingClaims.map(claim => {
    const item = state.items.find(record => record.id === claim.itemId);
    const claimant = users.find(record => record.id === claim.userId);
    const answer = String(claim.verification || "No verification response provided");
    const snippet = answer.length > 100 ? `${answer.slice(0, 97)}…` : answer;
    return `<article class="admin-pending-row">
      <div class="admin-pending-copy">
        <p><strong>#${escapeHtml(claim.id)}</strong> <span>·</span> Item <strong>#${escapeHtml(item?.id || "Unknown")}</strong>: ${escapeHtml(item?.name || "Listing unavailable")} <span class="badge pending">Pending Admin Review</span></p>
        <p><strong>Claimant:</strong> ${escapeHtml(claimant?.name || "Student")} (${escapeHtml(claimant?.detail || "")}) · Phone: ${escapeHtml(claimant?.phone || "Not provided")}</p>
        <p class="admin-answer"><strong>Answer Snippet:</strong> “${escapeHtml(snippet)}”</p>
      </div>
      <button type="button" class="button admin-review-button" data-page="claims" data-admin-tab="claims">◎ &nbsp; Review Claim &amp; Verify</button>
    </article>`;
  }).join("") : '<p class="empty-message admin-empty">No ownership claims are waiting for review in this period.</p>';

  const locationCounts = new Map();
  items.forEach(item => locationCounts.set(item.location, (locationCounts.get(item.location) || 0) + 1));
  const hotspots = [...locationCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  document.getElementById("admin-hotspots").innerHTML = hotspots.length ? hotspots.map(([location, count]) => {
    const percentage = total ? Math.round((count / total) * 100) : 0;
    return `<div class="hotspot-row"><div><span>♧ &nbsp;${escapeHtml(location)}</span><span>${count} ${count === 1 ? "item" : "items"} (${percentage}%)</span></div><div class="hotspot-track"><span style="width:${percentage}%"></span></div></div>`;
  }).join("") : '<p class="empty-message admin-empty">No item reports were recorded in this period.</p>';
}

function downloadAdminReport() {
  const { start, end, items, claims } = getAdminPeriodData();
  const returned = items.filter(item => item.status === "Returned").length;
  const pending = claims.filter(claim => claim.status === "Pending").length;
  const rows = [
    ["CampusFind Administrative Summary"],
    ["Period", `${start} to ${end}`],
    ["Total reports", items.length],
    ["Found reports", items.filter(item => item.type === "Found").length],
    ["Lost reports", items.filter(item => item.type === "Lost").length],
    ["Recovered items", returned],
    ["Recovery rate", `${items.length ? Math.round(returned / items.length * 100) : 0}%`],
    ["Claims awaiting review", pending],
    [],
    ["Hotspot", "Reports"]
  ];
  const hotspots = new Map();
  items.forEach(item => hotspots.set(item.location, (hotspots.get(item.location) || 0) + 1));
  [...hotspots.entries()].sort((a, b) => b[1] - a[1]).forEach(row => rows.push(row));
  const csv = rows.map(row => row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `campusfind-admin-report-${start}-to-${end}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

