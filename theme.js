// Runs before the page is drawn, so a chosen theme never flashes the other one.
try {
  const theme = localStorage.getItem("theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch { /* storage can be off: the page follows Windows */ }
document.documentElement.classList.add("js");
