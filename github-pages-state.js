/* GitHub Pages helper: persist front-end preferences/page state only. */
(() => {
  const KEY = "campusFindCurrentPage";
  try {
    const file = location.pathname.split("/").pop().toLowerCase();
    const map = {
      "overview.html":"home","browse.html":"browse","report-lost.html":"lost",
      "report-found.html":"found","claims.html":"claims",
      "admin-dashboard.html":"admin-dashboard","admin-manage.html":"admin-manage"
    };
    if (map[file]) sessionStorage.setItem(KEY, map[file]);
    window.addEventListener("pageshow", () => {
      const theme = localStorage.getItem("campusFindTheme");
      if (theme) document.documentElement.dataset.theme = theme;
    });
  } catch (_) {}
})();
