function renderItemCard(item) {
  const icon = icons[item.category] || icons.Other;
  const hasClaim = state.claims.some(claim => claim.itemId === item.id && claim.userId === state.currentUser);
  const canClaim = item.type === "Found" && item.status === "Available" && item.owner !== state.currentUser && !hasClaim;
  const typeClass = item.type === "Lost" ? "lost" : item.status === "Claim Pending" ? "pending" : "";
  const statusClass = item.status === "Pending Review" ? "pending-review" : item.status === "Open" ? "open" : "";
  return `<article class="item-card">
    <div class="item-picture ${icon[1]}">${item.imageMode !== "icon" && item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}">` : escapeHtml(item.emoji || icon[0])}<span class="item-type ${typeClass}">${item.type === "Lost" ? "Lost report" : "Found item"}</span></div>
    <div class="item-content"><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.description)}</p>
      <div class="item-meta"><span>◉ ${escapeHtml(item.location)}</span><span>◷ ${formatDate(item.date)}</span><span>${escapeHtml(item.category)} · ${escapeHtml(item.colour)}</span></div>
      <div class="item-actions"><span class="status ${statusClass}">${escapeHtml(item.status)}</span><button class="button mini ${canClaim ? "" : "outline"}" data-item="${escapeHtml(item.id)}" data-action="details">${canClaim ? "Claim item" : "View details"}</button></div>
    </div></article>`;
}

function renderItems() {
  const found = state.items.filter(item => isBrowseableItem(item) && item.type === "Found").slice(0, 5);
  document.getElementById("home-items").innerHTML = found.map(renderItemCard).join("");
  renderDirectory();
}

function isBrowseableItem(item) {
  return item.published && item.status !== "Returned" && item.status !== "Recovered";
}

function filteredItems() {
  const query = document.getElementById("search").value.trim().toLowerCase();
  const category = document.getElementById("category-filter").value;
  const location = document.getElementById("location-filter").value;
  const type = document.getElementById("type-filter").value;
  return state.items.filter(item => {
    if (!isBrowseableItem(item)) return false;
    const text = `${item.name} ${item.category} ${item.colour} ${item.location} ${item.description} ${item.id}`.toLowerCase();
    return (!query || text.includes(query)) && (!category || item.category === category) &&
      (!location || item.location.toLowerCase().includes(location.toLowerCase())) &&
      (!type || item.type === type);
  }).sort((a, b) => b.date.localeCompare(a.date));
}

function renderDirectory() {
  const results = filteredItems();
  document.getElementById("results-count").textContent = `${results.length} matching ${results.length === 1 ? "record" : "records"}`;
  const grid = document.getElementById("all-items");
  const table = document.getElementById("table-wrap");
  grid.hidden = currentView !== "grid";
  table.hidden = currentView !== "table";
  if (!results.length) {
    grid.innerHTML = '<div class="empty-message">No matching listings. Try different filters or report an item.</div>';
    table.innerHTML = "";
    return;
  }
  grid.innerHTML = results.map(renderItemCard).join("");
  table.innerHTML = `<table><thead><tr><th>Report</th><th>Item</th><th>Category</th><th>Location</th><th>Date</th><th>Status</th><th></th></tr></thead><tbody>${results.map(item => `<tr><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.category)}</td><td>${escapeHtml(item.location)}</td><td>${formatDate(item.date)}</td><td>${escapeHtml(item.status)}</td><td><button class="button mini outline" data-item="${escapeHtml(item.id)}" data-action="details">View</button></td></tr>`).join("")}</tbody></table>`;
}

