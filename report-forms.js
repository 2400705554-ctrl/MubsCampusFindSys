function addReport(event, type) {
  event.preventDefault();
  if (!currentUser().id) {
    openAuthModal("register");
    toast("Register or sign in before submitting a report.");
    return;
  }
  const form = event.currentTarget;
  const values = new FormData(form);
  const file = values.get("photo");
  const finish = async image => {
    try {
      await apiRequest("report", {
        type,
        category: String(values.get("category")),
        name: String(values.get("name")).trim(),
        colour: String(values.get("colour")).trim() || "Not specified",
        location: normalizeLocation(String(values.get("location"))),
        date: String(values.get("date")),
        description: String(values.get("description")).trim(),
        secret: String(values.get("secret") || "").trim(),
        collection: String(values.get("collection") || ""),
        image: image || null
      });
    } catch (error) {
      toast(error.message);
      return;
    }
    form.reset();
    updateCountsAndViews();
    const successMessage = "Report received. It is private until a campus administrator reviews and publishes it.";
    if (currentUser().role === "Admin") {
      adminManageTab = "posts";
      try {
        sessionStorage.setItem("campusFindReportSuccess", successMessage);
      } catch (error) {
        console.error("Could not save the report confirmation.", error);
        toast(successMessage);
      }
      showPage("admin-manage");
    } else {
      window.location.href = "claims.html?tab=lost&submitted=1";
    }
  };
  if (file instanceof File && file.size > 0) {
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
      toast("Choose an image smaller than 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => finish(String(reader.result));
    reader.onerror = () => toast("The selected photo could not be read.");
    reader.readAsDataURL(file);
  } else {
    finish("");
  }
}

