// Runs before the page is drawn, so a chosen theme never flashes the other one.
try {
  const theme = localStorage.getItem("theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch { /* storage can be off: the page follows Windows */ }
document.documentElement.classList.add("js");

// The first page is in English. Whoever reads another of its languages goes on to that one, unless English was picked from the menu.
(() => {
  const page = document.documentElement, langs = (page.dataset.langs || "").split(" ");
  if (langs.length < 2) return;
  const known = tag => {
    const [base, ...rest] = tag.toLowerCase().split("-"), place = rest.join("-");
    if (base === "pt") return !place || place === "br" ? "pt-br" : "pt-pt";
    if (base === "zh") return /hant|tw|hk|mo/.test(place) ? "zh-tw" : "zh-cn";
    return base === "en" || langs.includes(base) ? base : "";
  };
  let lang;
  try { lang = localStorage.getItem("lang"); } catch { /* storage can be off */ }
  lang ||= (navigator.languages || []).map(known).find(Boolean);
  if (!langs.includes(lang)) return;
  page.hidden = true;
  location.replace(`${lang}/${location.search}${location.hash}`);
})();
