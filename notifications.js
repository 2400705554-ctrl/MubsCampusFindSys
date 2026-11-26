function getNotifications(user) {
  if (user.role === "Admin") {
    const pendingReports = state.pendingReports || state.items
      .filter(item => !item.published)
      .map(item => ({
        id: item.id,
        type: item.type,
        name: item.name,
        date: item.originalSubmission?.submittedAt?.slice(0, 10) || item.date
      }));
    const reportNotifications = pendingReports.map(report => ({
      id: `admin:${user.id}:report:${report.id}:review`,
      title: "Item report needs review",
      message: `${report.type} report “${report.name}” is waiting for review and publication.`,
      date: report.date,
      type: "item-review",
      itemId: report.id
    }));
    const pendingClaims = state.pendingClaims || state.claims
      .filter(claim => claim.status === "Pending")
      .map(claim => {
        const item = state.items.find(record => record.id === claim.itemId);
        const claimant = users.find(record => record.id === claim.userId);
        return {
          id: claim.id,
          itemId: claim.itemId,
          itemName: item?.name || "an item",
          claimantName: claimant?.name || "A student",
          date: claim.createdAt
        };
      });
    const claimNotifications = pendingClaims.map(claim => {
      return {
        id: `admin:${user.id}:claim:${claim.id}:pending`,
        title: "Claim needs review",
        message: `${claim.claimantName || "A student"} submitted a claim for ${claim.itemName || "an item"}.`,
        date: claim.date,
        type: "claim-review",
        claimId: claim.id
      };
    });
    const matches = (state.pendingMatches || []).map(match => ({
      id: `admin:${user.id}:match:${match.lostId}:${match.foundId}`,
      title: "Potential item match",
      message: `Found item “${match.foundName}” at ${match.location} may match lost report ${match.lostId}.`,
      date: match.date,
      type: "admin-match",
      itemId: match.foundId
    }));
    return [...reportNotifications, ...claimNotifications, ...matches].sort((a, b) => b.date.localeCompare(a.date));
  }
  const matches = getStudentMatches(user.id).map(({ found, lost }) => ({
    id: `match:${user.id}:${lost.id}:${found.id}`,
    title: "Potential item match",
    message: found.isOwner
      ? `Your found report “${found.name}” may match lost report ${lost.id}.`
      : `${found.name} found at ${found.location} may match your lost report ${lost.id}.`,
    date: found.date,
    type: "match",
    itemId: found.id
  }));
  const claims = state.claims.filter(claim => claim.userId === user.id).map(claim => {
    const item = state.items.find(record => record.id === claim.itemId);
    const details = {
      Pending: ["Claim submitted", `Your claim for ${item?.name || "an item"} is awaiting review.`],
      Approved: ["Claim approved", `Your claim for ${item?.name || "an item"} was approved. Arrange collection with MUBS Security.`],
      Rejected: ["Claim update", `Your claim for ${item?.name || "an item"} was not approved. Review the determination for details.`]
    }[claim.status];
    if (!details) return null;
    return {
      id: `claim:${claim.id}:${claim.status.toLowerCase()}`,
      title: details[0],
      message: details[1],
      date: claim.resolvedAt || claim.createdAt,
      type: "claim-status",
      claimId: claim.id
    };
  }).filter(Boolean);
  const publishedReports = state.studentPublications || state.items
    .filter(item => item.owner === user.id && item.published && (item.publishedAt || item.takenAt));
  const reportClaimEvents = state.studentClaimNotifications || [];
  const reportNotifications = publishedReports.flatMap(report => {
    const notifications = [];
    if (report.publishedAt) {
      notifications.push({
        id: `student:${user.id}:report:${report.id}:published:${report.publishedAt}`,
        title: "Your report was approved",
        message: report.type === "Lost" && report.collection
          ? `Your lost report “${report.name}” was approved. Pick up the item at ${report.collection}.`
          : `Your ${report.type.toLowerCase()} report “${report.name}” was approved and is now posted.`,
        date: report.publishedAt.slice(0, 10),
        type: "report-published",
        itemId: report.id
      });
    }
    const handedOverViaClaim = report.type === "Found" && reportClaimEvents.some(claim =>
      claim.reportId === report.id && claim.reportType === "Found" && claim.status === "Approved"
    );
    if (report.takenAt && !handedOverViaClaim) {
      notifications.push({
        id: `student:${user.id}:report:${report.id}:taken:${report.takenAt}`,
        title: report.type === "Found" ? "Your found item was handed over" : "Your lost report was recovered",
        message: `${report.type === "Found" ? "Your found item" : "Your lost report"} “${report.name}” was marked ${report.type === "Found" ? "returned to its owner" : "recovered"} and removed from Browse.`,
        date: report.takenAt.slice(0, 10),
        type: "report-taken",
        itemId: report.id
      });
    }
    return notifications;
  });
  const reportClaimNotifications = reportClaimEvents.map(claim => {
    const isLostReport = claim.reportType === "Lost";
    const details = isLostReport
      ? {
          Pending: ["Possible match is being claimed", `A found item matching “${claim.reportName}” has a claim awaiting staff review.`],
          Approved: ["Possible match was handed over", `The found item “${claim.foundName}” matching “${claim.reportName}” was handed over after staff approval.`]
        }[claim.status]
      : {
          Pending: ["Your found item has a claim", `A student submitted a claim for “${claim.reportName}”. Staff will review it before handover.`],
          Approved: ["Your found item was handed over", `Your item “${claim.reportName}” was handed over after staff approval.`],
          Rejected: ["Claim on your item was declined", `The claim for “${claim.reportName}” was declined; your item remains available.`]
        }[claim.status];
    if (!details) return null;
    return {
      id: `student:${user.id}:report:${claim.reportId}:claim:${claim.claimId}:${claim.status.toLowerCase()}`,
      title: details[0],
      message: details[1],
      date: claim.date,
      type: "report-claim",
      itemId: claim.reportId
    };
  }).filter(Boolean);
  return [...matches, ...claims, ...reportNotifications, ...reportClaimNotifications]
    .sort((a, b) => b.date.localeCompare(a.date));
}

function renderNotifications() {
  const user = currentUser();
  const notifications = getNotifications(user);
  const unread = notifications.filter(notification => !state.readNotifications.includes(notification.id));
  const button = document.getElementById("notification-button");
  const count = document.getElementById("notification-count");
  button.setAttribute("aria-label", unread.length ? `Notifications, ${unread.length} unread` : "Notifications");
  button.setAttribute("aria-expanded", String(!document.getElementById("notification-panel").hidden));
  count.hidden = unread.length === 0;
  count.textContent = unread.length > 99 ? "99+" : String(unread.length);
  document.getElementById("notification-dot").hidden = unread.length === 0;
  document.getElementById("notification-list").innerHTML = notifications.length
    ? notifications.map(notification => {
      const isRead = state.readNotifications.includes(notification.id);
      return `<button type="button" class="notification-entry ${isRead ? "read" : "unread"}" data-notification-id="${escapeHtml(notification.id)}" data-notification-type="${notification.type}" ${notification.itemId ? `data-item-id="${escapeHtml(notification.itemId)}"` : ""} ${notification.claimId ? `data-claim-id="${escapeHtml(notification.claimId)}"` : ""}>
        <span class="notification-entry-dot" aria-hidden="true"></span>
        <span class="notification-entry-copy"><strong>${escapeHtml(notification.title)}</strong><span>${escapeHtml(notification.message)}</span><time>${formatDate(notification.date)}</time></span>
      </button>`;
    }).join("")
    : '<p class="notification-empty">You’re all caught up. Report approvals, matches, and claim updates will appear here.</p>';
  const markAll = document.getElementById("mark-notifications-read");
  markAll.disabled = unread.length === 0;
}

async function refreshAdminReviewQueue() {
  if (currentUser().role !== "Admin") return;
  try {
    const response = await fetch("api.php?action=admin-review-queue", { credentials: "same-origin" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not refresh item review notifications.");
    if (!Array.isArray(result.reports) || !Array.isArray(result.claims) || !Array.isArray(result.matches)) {
      throw new Error("The item review queue response was invalid.");
    }
    const isInitialQueue = state.pendingMatches === null;
    const previousMatches = state.pendingMatches || [];
    const previousMatchKeys = new Set(previousMatches.map(match => `${match.lostId}:${match.foundId}`));
    const previousReports = state.pendingReports || state.items
      .filter(item => !item.published)
      .map(item => ({ id: item.id }));
    const previousIds = new Set(previousReports.map(report => report.id));
    const previousClaims = state.pendingClaims || state.claims
      .filter(claim => claim.status === "Pending")
      .map(claim => ({ id: claim.id }));
    const previousClaimIds = new Set(previousClaims.map(claim => claim.id));
    state.pendingReports = result.reports;
    state.pendingClaims = result.claims;
    state.pendingMatches = result.matches;
    renderNotifications();
    const newlySubmitted = result.reports.filter(report => !previousIds.has(report.id));
    const newlyClaimed = result.claims.filter(claim => !previousClaimIds.has(claim.id));
    const newlyMatched = isInitialQueue ? [] : result.matches.filter(match =>
      !previousMatchKeys.has(`${match.lostId}:${match.foundId}`)
    );
    const updates = [];
    if (newlySubmitted.length) updates.push(`${newlySubmitted.length} new item ${newlySubmitted.length === 1 ? "report needs" : "reports need"} review`);
    if (newlyClaimed.length) updates.push(`${newlyClaimed.length} new ${newlyClaimed.length === 1 ? "claim needs" : "claims need"} review`);
    if (newlyMatched.length) updates.push(`${newlyMatched.length} new potential ${newlyMatched.length === 1 ? "match was" : "matches were"} detected`);
    if (updates.length) {
      toast(`${updates.join("; ")}.`);
    }
    adminReviewPollErrorNotified = false;
  } catch (error) {
    console.error("Could not refresh item review notifications.", error);
    if (!adminReviewPollErrorNotified) {
      toast("Could not refresh item review notifications. Check your connection.");
      adminReviewPollErrorNotified = true;
    }
  }
}

async function refreshStudentNotificationQueue() {
  if (currentUser().role !== "Student" || !currentUser().id) return;
  try {
    const response = await fetch("api.php?action=student-notification-queue", { credentials: "same-origin" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not refresh report notifications.");
    if (!Array.isArray(result.reports) || !Array.isArray(result.claims) || !Array.isArray(result.matches)) {
      throw new Error("The student notification response was invalid.");
    }
    const previousReports = state.studentPublications || state.items
      .filter(item => item.owner === currentUser().id && item.published && (item.publishedAt || item.takenAt));
    const previousPublishedKeys = new Set(previousReports.filter(report => report.publishedAt)
      .map(report => `${report.id}:${report.publishedAt}`));
    const previousTakenKeys = new Set(previousReports.filter(report => report.takenAt)
      .map(report => `${report.id}:${report.takenAt}`));
    const isInitialClaimQueue = state.studentClaimNotifications === null;
    const previousClaims = state.studentClaimNotifications || [];
    const previousClaimKeys = new Set(previousClaims.map(claim => `${claim.reportId}:${claim.claimId}:${claim.status}`));
    const isInitialMatchQueue = state.studentMatches === null;
    const previousMatchKeys = new Set((state.studentMatches || []).map(match => `${match.lostId}:${match.foundId}`));
    state.studentPublications = result.reports;
    state.studentClaimNotifications = result.claims;
    state.studentMatches = result.matches;
    renderNotifications();
    const newlyPublished = result.reports.filter(report =>
      report.publishedAt && !previousPublishedKeys.has(`${report.id}:${report.publishedAt}`)
    );
    const newlyTaken = result.reports.filter(report =>
      report.takenAt && !previousTakenKeys.has(`${report.id}:${report.takenAt}`)
    );
    const newlyClaimed = isInitialClaimQueue ? [] : result.claims.filter(claim =>
      !previousClaimKeys.has(`${claim.reportId}:${claim.claimId}:${claim.status}`)
    );
    const newlyMatched = isInitialMatchQueue ? [] : result.matches.filter(match =>
      !previousMatchKeys.has(`${match.lostId}:${match.foundId}`)
    );
    let listingChanged = false;
    for (const report of result.reports) {
      const item = state.items.find(record => record.id === report.id);
      const isPublished = Boolean(report.published);
      if (item && (item.status !== report.status || item.takenAt !== report.takenAt ||
                   item.collection !== report.collection ||
                   item.published !== isPublished || item.publishedAt !== report.publishedAt)) {
        item.status = report.status;
        item.takenAt = report.takenAt;
        item.collection = report.collection;
        item.published = isPublished;
        item.publishedAt = report.publishedAt;
        listingChanged = true;
      }
    }
    for (const claim of result.claims) {
      const item = state.items.find(record => record.id === claim.foundId);
      if (item && item.status !== claim.foundStatus) {
        item.status = claim.foundStatus;
        listingChanged = true;
      }
    }
    const matchesChanged = isInitialMatchQueue || previousMatchKeys.size !== result.matches.length ||
      result.matches.some(match => !previousMatchKeys.has(`${match.lostId}:${match.foundId}`));
    if (listingChanged || matchesChanged) {
      renderHome();
      renderItems();
      renderClaims();
    }
    const updates = [];
    if (newlyPublished.length) updates.push("a report was approved and published");
    if (newlyTaken.length) updates.push("a reported item was taken");
    if (newlyClaimed.length) updates.push("there is an update on a claim involving your report");
    if (newlyMatched.length) updates.push(`${newlyMatched.length} new potential ${newlyMatched.length === 1 ? "match was" : "matches were"} found for your report${newlyMatched.length === 1 ? "" : "s"}`);
    if (updates.length) {
      toast(`You have a notification: ${updates.join("; ")}.`);
    }
    studentPublicationPollErrorNotified = false;
  } catch (error) {
    console.error("Could not refresh student report notifications.", error);
    if (!studentPublicationPollErrorNotified) {
      toast("Could not refresh report notifications. Check your connection.");
      studentPublicationPollErrorNotified = true;
    }
  }
}

async function refreshListingStatuses() {
  try {
    const response = await fetch("api.php?action=listing-statuses", { credentials: "same-origin" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not refresh item availability.");
    if (!Array.isArray(result.statuses)) throw new Error("The listing status response was invalid.");
    const statuses = new Map(result.statuses.map(item => [item.id, item]));
    let changed = false;
    for (const item of state.items) {
      const latest = statuses.get(item.id);
      if (!latest) continue;
      const isPublished = Boolean(latest.published);
      if (item.status !== latest.status || item.published !== isPublished) {
        item.status = latest.status;
        item.published = isPublished;
        changed = true;
      }
    }
    if (changed) {
      renderHome();
      renderItems();
      renderClaims();
      renderAdminDashboard();
      renderAdminManage();
      renderNotifications();
    }
    listingStatusPollErrorNotified = false;
  } catch (error) {
    console.error("Could not refresh item availability.", error);
    if (!listingStatusPollErrorNotified) {
      toast("Could not refresh item availability. Check your connection.");
      listingStatusPollErrorNotified = true;
    }
  }
}

function markNotificationsRead(notificationIds) {
  const updatedIds = [...new Set([...state.readNotifications, ...notificationIds])];
  if (updatedIds.length === state.readNotifications.length) return;
  state.readNotifications = updatedIds;
  try {
    localStorage.setItem(`campusFindReadNotifications:${state.currentUser}`, JSON.stringify(updatedIds));
  } catch (error) {
    console.error("Could not save notification read status.", error);
    toast("Notification read status could not be saved on this device.");
  }
  renderNotifications();
}

// Page navigation and account details
async function openAdminReportFromNotification(itemId) {
  const response = await fetch("api.php?action=bootstrap", { credentials: "same-origin" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not load the item report.");
  if (result.user?.role !== "Admin") throw new Error("Sign in as an administrator to review item reports.");
  applyServerState(result);
  updateCountsAndViews();
  adminManageTab = "posts";
  showPage("admin-manage");
  const item = state.items.find(record => record.id === itemId);
  if (!item || item.published) {
    toast("This report has already been reviewed or is no longer available.");
    return false;
  }
  openItemModeration(itemId);
  return true;
}

async function openAdminClaimFromNotification(claimId) {
  const response = await fetch("api.php?action=bootstrap", { credentials: "same-origin" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not load the claim.");
  if (result.user?.role !== "Admin") throw new Error("Sign in as an administrator to review claims.");
  applyServerState(result);
  updateCountsAndViews();
  const claim = state.claims.find(record => record.id === claimId);
  if (!claim) {
    toast("This claim is no longer available.");
    return false;
  }
  adminClaimFilter = "all";
  showPage("claims");
  renderClaims();
  openClaimReview(claimId);
  return true;
}

async function openStudentReportFromNotification(itemId) {
  const studentId = currentUser().id;
  const response = await fetch("api.php?action=bootstrap", { credentials: "same-origin" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not load your approved report.");
  if (result.user?.role !== "Student" || result.user.id !== studentId) {
    throw new Error("Sign in to the student account that submitted this report.");
  }
  applyServerState(result);
  updateCountsAndViews();
  const item = state.items.find(record => record.id === itemId && record.owner === studentId);
  if (!item || !item.published) {
    toast("This report is no longer published.");
    return false;
  }
  showPage("browse");
  renderItems();
  openItem(itemId);
  return true;
}

async function openMatchFromNotification(itemId) {
  const user = currentUser();
  const response = await fetch("api.php?action=bootstrap", { credentials: "same-origin" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not load the matching item.");
  if (!result.user || result.user.id !== user.id ||
      (result.user.role !== "Student" && result.user.role !== "Admin")) {
    throw new Error("Sign in to the account that received this match notification.");
  }
  applyServerState(result);
  updateCountsAndViews();
  const item = state.items.find(record => record.id === itemId && record.published &&
    record.status !== "Returned" && record.status !== "Recovered");
  if (!item) {
    toast("This matching item is no longer available.");
    return false;
  }
  showPage("browse");
  renderItems();
  openItem(itemId);
  return true;
}

// Recovery reports and CSV downloads
