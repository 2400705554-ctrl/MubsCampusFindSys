function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  const toggle = document.getElementById("theme-toggle");
  document.getElementById("theme-icon").textContent = isDark ? "☀" : "☾";
  document.getElementById("theme-label").textContent = isDark ? "Light" : "Dark";
  toggle.setAttribute("aria-pressed", String(isDark));
  toggle.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
}

let savedTheme = "light";
try {
  const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
  if (storedTheme === "light" || storedTheme === "dark") savedTheme = storedTheme;
} catch (error) {
  console.error("Could not load CampusFind theme preference.", error);
}
applyTheme(savedTheme);

document.getElementById("theme-toggle").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (error) {
    console.error("Could not save CampusFind theme preference.", error);
    toast("Theme changed, but the preference could not be saved.");
  }
});

async function initializeCampusFind() {
  try {
    const response = await fetch("api.php?action=bootstrap", { credentials: "same-origin" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not load CampusFind.");
    applyServerState(result);
    renderedRole = currentUser().role;
    updateCountsAndViews();
    const pageByFile = {
      "overview.html": "home",
      "browse.html": "browse",
      "report-lost.html": "lost",
      "report-found.html": "found",
      "claims.html": "claims",
      "admin-dashboard.html": "admin-dashboard",
      "admin-manage.html": "admin-manage"
    };
    const currentFile = window.location.pathname.split("/").pop().toLowerCase();
    const navigationParams = new URLSearchParams(window.location.search);
    let initialPage = pageByFile[currentFile] || (currentUser().role === "Admin" ? "admin-dashboard" : "home");
    const isAdminPage = initialPage === "admin-dashboard" || initialPage === "admin-manage";
    if (isAdminPage && currentUser().role !== "Admin") initialPage = "home";
    try {
      const savedPage = sessionStorage.getItem("campusFindCurrentPage");
      if (!pageByFile[currentFile] && state.currentUser && savedPage && document.getElementById(savedPage)?.classList.contains("page") &&
          (!["admin-dashboard", "admin-manage"].includes(savedPage) || currentUser().role === "Admin")) {
        initialPage = savedPage;
      }
    } catch (error) {
      console.error("Could not restore the current CampusFind page.", error);
    }
    if (initialPage === "claims" && navigationParams.get("tab") === "lost") activeTab = "lost";
    showPage(initialPage);
    if (navigationParams.get("submitted") === "1") {
      toast("Report received. It is private until a campus administrator reviews and publishes it.");
      window.history.replaceState(null, "", window.location.pathname);
    } else {
      try {
        const reportSuccess = sessionStorage.getItem("campusFindReportSuccess");
        if (reportSuccess) {
          sessionStorage.removeItem("campusFindReportSuccess");
          toast(reportSuccess);
        }
      } catch (error) {
        console.error("Could not restore the report confirmation.", error);
      }
    }
  } catch (error) {
    updateCountsAndViews();
    showPage("home");
    toast(error.message);
    openAuthModal();
  }
}

initializeCampusFind();
