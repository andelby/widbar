const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const darkScheme = matchMedia("(prefers-color-scheme: dark)");
const root = document.documentElement;
const theme = () => root.dataset.theme || (darkScheme.matches ? "dark" : "light");

// The pages in other languages are one folder down, with a words.js that has the texts by their English ones.
const home = new URL(".", document.currentScript.src).pathname;
const told = typeof words === "undefined" ? {} : words;
const say = (text, values = {}) => (told[text] || text).replace(/{(\w+)}/g, (whole, name) => values[name] ?? whole);

function make(tag, name, text) {
  const element = document.createElement(tag);
  if (name) element.className = name;
  if (text) element.textContent = text;
  return element;
}

/* ------------------------------------------------------------ pictures of the real widgets, by day and by night */

// pictures.js has the size of each one, and whether it also moves: as a whole, or only in one part of it.
let settled = false;
let modern = true; // AVIF, until a browser says that it cannot
const still = (name, end = "") => `${home}assets/site/${name}-${theme()}${end}.${modern && light.test(name) ? "avif" : "webp"}`;
const film = name => `${home}assets/site/${name}-${theme()}-film.avif`;
const fetched = file => { const image = new Image(); image.src = file; return image.decode().then(() => image); };

function draw(image) {
  const name = image.dataset.pic, known = pictures[name];
  if (!known) return;
  const file = still(name), [width, height, moves] = known;
  if (image.dataset.moving === file) return;
  image.width = width;
  image.height = height;
  image.onerror = () => { if (modern && file.endsWith(".avif")) { modern = false; drawAll(); } };
  image.src = file;
  delete image.dataset.moving;
  image.parentElement?.querySelector(".moving")?.remove();
  if (!moves || !settled || calm.matches) return;
  const same = () => image.src.endsWith(file) && !image.dataset.moving;
  if (moves === 1) {
    fetched(film(name)).then(moving => { if (same()) { image.src = moving.src; image.dataset.moving = file; } }).catch(() => { /* the still one stays */ });
    return;
  }
  Promise.all([fetched(film(name)), fetched(still(name, "-rest"))]).then(([moving, rest]) => {
    if (!same() || !image.parentElement) return;
    const [x, y, w, h] = moves;
    moving.className = "moving";
    moving.alt = "";
    moving.style.left = `${x / width * 100}%`;
    moving.style.top = `${y / height * 100}%`;
    moving.style.width = `${w / width * 100}%`;
    moving.style.height = `${h / height * 100}%`;
    image.src = rest.src;
    image.dataset.moving = file;
    image.after(moving);
  }).catch(() => { /* the still one stays */ });
}
const drawAll = () => $$("img[data-pic]").forEach(draw);

function picture(name, alt = "", lazy) {
  const image = new Image();
  image.alt = alt;
  if (lazy) image.loading = "lazy";
  image.dataset.pic = name;
  // Once it has its place on the page, so that what moves can be put over it.
  draw(image);
  if (settled && pictures[name]?.[2]) queueMicrotask(() => draw(image));
  return image;
}
function glass(name, alt, lazy) {
  const frame = make("div", "glass");
  frame.append(picture(name, alt, lazy));
  return frame;
}

$("#theme-too").addEventListener("click", () => $("#theme").click());
$("#theme").addEventListener("click", () => {
  const change = () => {
    root.dataset.theme = theme() === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch { /* the choice lasts for this visit */ }
    drawAll();
  };
  // A second click during the change cuts the first one's fade short, which is fine.
  if (document.startViewTransition && !calm.matches) document.startViewTransition(change).ready.catch(() => {}); else change();
});
darkScheme.addEventListener("change", drawAll);
// What moves is fetched once everything else is there.
addEventListener("load", () => { settled = true; drawAll(); });

const head = $(".head");
const atTop = () => head.classList.toggle("over", scrollY > 12);
addEventListener("scroll", atTop, { passive: true });
atTop();

/* ------------------------------------------------------------ the taskbar at the top of the page */

const barWidgets = [
  { id: "weather", strip: "strip-weather", window: "window-weather", name: "Weather", alt: say("23 degrees and partly cloudy"), open: say("The Weather widget's window: the next hours, a warning for thunderstorms and the other cities") },
  { id: "media", strip: "strip-media-bars", window: "window-media", most: .84, name: "Media", alt: say("Midnight Drive is playing"), open: say("The Media widget's window: the cover, the sound as it moves, and the buttons to pause and skip") },
  { id: "calendar", strip: "strip-calendar", window: "window-calendar", name: "Calendar", alt: say("Next event, Write the proposal, in 21 minutes"), open: say("The Calendar widget's window: the day's events on a timeline, with a button to join the call") },
  { id: "system", strip: "strip-system", window: "window-system", name: "System Metrics", alt: say("Processor, memory and graphics card"), open: say("The System Metrics widget's window: charts for processor, memory, graphics card, network and disk") },
  { id: "stocks", strip: "strip-stocks", window: "window-stocks", name: "Stock Watcher", alt: say("NVDA is up 2.08 percent today"), open: say("The Stock Watcher widget's window: a list of stocks, each with the day's chart") }
].filter(widget => pictures[widget.strip] && pictures[widget.window]);
const hero = $(".hero"), bar = $("#bar-widgets"), openWindow = $("#window");
const narrow = matchMedia("(max-width: 900px)");
let opened = null, shown = [], touched = false, round = 0;

for (const widget of barWidgets) {
  const button = widget.button = make("button", "bar-widget");
  button.type = "button";
  button.setAttribute("aria-expanded", "false");
  button.append(picture(widget.strip, say("{name} widget. {what}. Opens its window.", { name: widget.name, what: widget.alt })));
  button.addEventListener("click", () => {
    touched = true;
    openWindow.setAttribute("aria-live", "polite");
    open(opened === widget ? null : widget);
  });
  bar.append(button);
}

/* Like WidBar on the real taskbar: only the widgets there is room for. */
function fit() {
  const unit = parseFloat(getComputedStyle(hero).getPropertyValue("--u")) || 1;
  const style = getComputedStyle(bar);
  let room = bar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  shown = [];
  for (const widget of barWidgets) {
    const width = pictures[widget.strip][0] * unit;
    const fits = width <= room + 1;
    widget.button.hidden = !fits;
    if (!fits) continue;
    room -= width + 6 * unit;
    shown.push(widget);
  }
  if (narrow.matches) {
    const tallest = Math.max(...shown.map(widget => size(widget).height));
    openWindow.style.height = `${tallest}px`;
  } else openWindow.style.height = "";
  if (opened && !shown.includes(opened)) open(shown[0]); else place();
}

function size(widget) {
  const [width, height] = pictures[widget.window];
  const small = narrow.matches;
  const wide = small ? openWindow.clientWidth : hero.clientWidth - $(".hero-words").offsetLeft - $(".hero-words").offsetWidth - 60;
  const tall = small ? 560 : hero.clientHeight - 64 - bar.parentElement.offsetHeight - 36;
  const by = Math.min(widget.most || 1.25, wide / width, tall / height);
  return { width: width * by, height: height * by };
}

function place() {
  if (!opened?.frame) return;
  const { width } = size(opened), frame = opened.frame;
  frame.style.width = `${width}px`;
  frame.style.setProperty("--w", `${width}px`);
  if (narrow.matches) { frame.style.left = ""; return; }
  const words = $(".hero-words"), button = opened.button.getBoundingClientRect();
  const from = words.offsetLeft + words.offsetWidth + 40;
  frame.style.left = `${Math.max(from, Math.min(button.left + button.width / 2 - width / 2, hero.clientWidth - width - 14))}px`;
}

function open(widget) {
  for (const other of barWidgets) {
    const on = other === widget;
    other.button.setAttribute("aria-expanded", String(on));
    if (!on && other.frame) { other.frame.classList.remove("open"); other.frame.setAttribute("aria-hidden", "true"); }
  }
  opened = widget;
  if (!widget) return;
  if (!widget.frame) {
    widget.frame = glass(widget.window, widget.open);
    openWindow.append(widget.frame);
  }
  widget.frame.removeAttribute("aria-hidden");
  place();
  widget.frame.getBoundingClientRect();
  widget.frame.classList.add("open");
}

// The clock comes first: it takes room on the taskbar.
function tick() {
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), date = now.toLocaleDateString();
  for (const clock of $$(".clock .time")) clock.textContent = time;
  for (const clock of $$(".clock .date")) clock.textContent = date;
  setTimeout(tick, 60000 - now % 60000);
}
tick();

/* The widgets arrive on an ordinary taskbar, then each one opens in turn, once. */
fit();
barWidgets.forEach((widget, index) => setTimeout(() => widget.button.classList.add("in"), calm.matches ? 0 : 350 + index * 130));
setTimeout(() => { if (!touched) open(shown[0]); }, calm.matches ? 0 : 1100);
if (!calm.matches) {
  const turn = setInterval(() => {
    if (touched || round >= shown.length) { clearInterval(turn); return; }
    if (document.hidden || scrollY > innerHeight * .5) return;
    round++;
    open(shown[round % shown.length]);
    const next = shown[(round + 1) % shown.length];
    new Image().src = still(next.window);
  }, 4800);
}
bar.addEventListener("focusin", () => { if (bar.querySelector(":focus-visible")) touched = true; });
bar.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") touched = true; });
addEventListener("keydown", event => { if (event.key === "Escape" && opened && !$("dialog[open]")) { touched = true; open(null); } });
addEventListener("resize", fit);


/* ------------------------------------------------------------ the looks of one widget */

const looks = [["bars", say("Bars")], ["wave", say("Soft wave")], ["dots", say("Pulse dots")], ["capsules", say("Capsules")], ["line", say("Neon line")], ["orbit", say("Orbit")], ["particles", say("Particles")], ["aurora", say("Aurora")]];
const styleStrip = $("#style-strip");
$("#styles").append(...looks.map(([id, name], index) => {
  const button = make("button", "", name);
  button.type = "button";
  button.setAttribute("aria-pressed", String(!index));
  button.addEventListener("click", () => {
    for (const other of $$("#styles button")) other.setAttribute("aria-pressed", String(other === button));
    styleStrip.dataset.pic = `strip-media-${id}`;
    draw(styleStrip);
  });
  return button;
}));

/* ------------------------------------------------------------ several widgets in one spot */

const stack = $("#stack");
const inStack = [["strip-weather", say("Weather: 23 degrees")], ["strip-stocks", say("Stock Watcher: NVDA is up")], ["strip-sports", say("Sports Scores: Northport 2, Riverside 1")], ["strip-focus", say("Pomodoro Focus: 12 minutes left")]]
  .map(([name, alt]) => picture(name, alt, true));
let onTop = 0, moved = false, armed = false, lastTurn = 0;
stack.append(...inStack);
function turnStack(by) {
  onTop = (onTop + by + inStack.length) % inStack.length;
  inStack.forEach((image, index) => {
    const after = (index - onTop + inStack.length) % inStack.length;
    image.className = !after ? "" : after === inStack.length - 1 ? "above" : "below";
    image.setAttribute("aria-hidden", String(!!after));
  });
}
turnStack(0);
// The wheel turns the stack only when the pointer was moved onto it, so that scrolling the page never gets stuck here.
stack.addEventListener("pointermove", event => { if (event.movementX || event.movementY) armed = true; });
stack.addEventListener("pointerleave", () => { armed = false; });
addEventListener("scroll", () => { armed = false; }, { passive: true });
stack.addEventListener("wheel", event => {
  if (!armed) return;
  event.preventDefault();
  moved = true;
  if (event.timeStamp - lastTurn < 260) return;
  lastTurn = event.timeStamp;
  turnStack(event.deltaY > 0 ? 1 : -1);
}, { passive: false });
stack.addEventListener("click", () => { moved = true; turnStack(1); });
$("#stack-next").addEventListener("click", () => { moved = true; turnStack(1); });
stack.addEventListener("keydown", event => {
  const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!by) return;
  event.preventDefault();
  moved = true;
  turnStack(by);
});
let stackSeen = false, turns = 0;
new IntersectionObserver(entries => { stackSeen = entries.at(-1).isIntersecting; }).observe(stack);
if (!calm.matches) setInterval(() => { if (stackSeen && !moved && turns < 8 && !stack.matches(":hover")) { turns++; turnStack(1); } }, 3200);

/* ------------------------------------------------------------ apps come first */

const room = $("#room"), roomApps = $(".room-apps"), roomWidgets = $$(".room-widgets img");
const apps = ["explorer", "edge", "store", "photos", "outlook", "notepad", "settings", "calculator", "player", "terminal", "paint", "camera", "clock", "snip"];
const APP = 48;
const own = [...roomApps.children]; // Start and Search, always there
const openApps = () => roomApps.children.length - own.length;
// 48 is an app and its gap, 28 the ends of the bar, 24 the air before the widgets.
const roomFor = count => room.clientWidth - (own.filter(cell => cell.offsetWidth).length + count) * APP - 28;
const most = () => Math.min(apps.length, Math.floor(roomFor(0) / APP));
const wide = image => pictures[image.dataset.pic][0] * image.offsetHeight / 48;
function appIcon(name) {
  const cell = make("i", "on"), image = new Image(24, 24);
  image.alt = "";
  image.src = `${home}assets/site/app-${name}.webp`;
  cell.append(image);
  return cell;
}
function setApps(wanted) {
  const count = Math.max(1, Math.min(wanted, most()));
  while (openApps() > count) roomApps.lastChild.remove();
  while (openApps() < count) roomApps.append(appIcon(apps[openApps()]));
  let left = roomFor(count) - 24;
  for (const image of [...roomWidgets].reverse()) {
    const fits = wide(image) <= left;
    image.classList.toggle("away", !fits);
    if (fits) left -= wide(image); else left = 0;
  }
  $("#room-open").disabled = count >= most();
}
// To begin with, as many apps as leave the widgets their place.
function fewApps() {
  const all = roomWidgets.reduce((sum, image) => sum + wide(image), 0), one = wide(roomWidgets.at(-1));
  return [3, 2].find(count => all <= roomFor(count) - 24) || [2].find(count => one <= roomFor(count) - 24) || 1;
}
$("#room-open").addEventListener("click", () => setApps(openApps() + 1));
$("#room-close").addEventListener("click", () => setApps(fewApps()));
setApps(fewApps());
let roomWide = innerWidth;
addEventListener("resize", () => { if (innerWidth !== roomWide) { roomWide = innerWidth; setApps(fewApps()); } });

/* ------------------------------------------------------------ moving the widgets on the desktop */

const desk = $("#desk"), tiles = $("#tiles"), landing = $(".landing");
const guideX = $(".guide-x"), guideY = $(".guide-y");
// As in WidBar: how near a side is caught by a line, the space between two widgets and at the edges,
// and how long one is held over another before the two trade places.
const SNAP = 7, GAP = 12, EDGE = 8, HOLD = 150;
const onDesk = [
  ["tile-weather", say("Weather: the next hours in Lisbon")],
  ["tile-music", say("Media: Midnight Drive by The Satellites is playing")],
  ["tile-system", say("System Metrics: processor, memory and graphics card as rings")],
  ["tile-match", say("Sports Scores: Northport 2, Riverside 1")],
  ["tile-clock", say("Calendar: a large clock with the date")],
  ["tile-focus", say("Pomodoro Focus: this week's focus time")],
  ["tile-tools", say("MultiTool: quick switches for Bluetooth, Wi-Fi and sound")],
  ["tile-battery", say("Device Battery Control: how much charge the devices have left")],
  ["tile-news", say("News: the top story")]
].filter(([name]) => pictures[name]).map(([name, alt]) => {
  const tile = glass(name, "", true);
  tile.classList.add("tile");
  tile.tabIndex = 0;
  tile.setAttribute("role", "img");
  tile.setAttribute("aria-label", say("{what}. Move it with the arrow keys.", { what: alt }));
  tile.pic = name;
  tiles.append(tile);
  return tile;
});
const shownTiles = () => onDesk.filter(tile => !tile.hidden);
let taken = []; // where the words and the icons are: widgets stay clear of them

function show(tile, at) {
  tile.style.setProperty("--dx", `${at.x}px`);
  tile.style.setProperty("--dy", `${at.y}px`);
}

/* In columns, beside the words or under them, like a tidy desktop. */
function arrange() {
  desk.style.minHeight = ""; // the height for a phone would stay when the window gets wider
  const box = desk.getBoundingClientRect();
  taken = [".desk-words", ".desk-icons"].map(name => $(name).getBoundingClientRect()).map(at => ({ x: at.left - box.left, y: at.top - box.top, w: at.width, h: at.height }));
  const [said, icons] = taken;
  const under = innerWidth <= 900;
  const from = under ? said.x : said.x + said.w + 56;
  const top = under ? icons.y + icons.h + 32 : 56;
  const width = desk.clientWidth - from - (under ? from : Math.max(24, said.x));
  const columns = Math.max(1, Math.round(width / 344));
  const wide = Math.min(372, (width - GAP * (columns - 1)) / columns);
  const start = under ? from + (width - columns * wide - GAP * (columns - 1)) / 2 : desk.clientWidth - Math.max(24, said.x) - columns * wide - GAP * (columns - 1);
  // Some room is left at the bottom, so that a tall widget can take the place of a short one.
  const limit = under ? top + (columns === 1 ? 700 : 860) : tiles.clientHeight - 72;
  const filled = Array(columns).fill(top);
  for (const tile of onDesk) {
    const [w, h] = pictures[tile.pic], high = h * wide / w;
    const free = filled.map((y, index) => [y, index]).sort((a, b) => a[0] - b[0]).find(([y]) => y + high <= limit);
    tile.hidden = !free;
    if (!free) continue;
    const index = free[1];
    tile.style.width = `${wide}px`;
    tile.at = { x: start + index * (wide + GAP), y: filled[index], w: wide, h: high };
    show(tile, tile.at);
    filled[index] += high + GAP;
  }
  desk.style.minHeight = under ? `${Math.max(...filled) + (columns === 1 ? 32 : 112) + $(".bar", desk).offsetHeight}px` : "";
}

const clear = (a, b, gap = GAP) =>
  a.x + a.w + gap <= b.x + .5 || b.x + b.w + gap <= a.x + .5 || a.y + a.h + gap <= b.y + .5 || b.y + b.h + gap <= a.y + .5;
const onArea = at => at.x >= EDGE - .5 && at.y >= EDGE - .5 && at.x + at.w <= tiles.clientWidth - EDGE + .5 && at.y + at.h <= tiles.clientHeight - EDGE + .5;
const inside = at => ({ ...at,
  x: Math.max(EDGE, Math.min(at.x, tiles.clientWidth - at.w - EDGE)),
  y: Math.max(EDGE, Math.min(at.y, tiles.clientHeight - at.h - EDGE)) });
const isFree = (at, others) => onArea(at) && others.every(other => clear(at, other));

/* Edges line up with the other widgets, like on the real desktop. */
function snap(at, others) {
  let bestX, bestY;
  const near = (best, to, now, line) => Math.abs(to - now) < SNAP && (!best || Math.abs(to - now) < Math.abs(best[0])) ? [to - now, line] : best;
  for (const other of others) {
    const right = other.x + other.w, bottom = other.y + other.h;
    for (const [to, line] of [[other.x, other.x], [right - at.w, right], [right + GAP, right + GAP], [other.x - GAP - at.w, other.x - GAP]]) bestX = near(bestX, to, at.x, line);
    for (const [to, line] of [[other.y, other.y], [bottom - at.h, bottom], [bottom + GAP, bottom + GAP], [other.y - GAP - at.h, other.y - GAP]]) bestY = near(bestY, to, at.y, line);
  }
  guideX.style.opacity = bestX ? .9 : 0;
  guideY.style.opacity = bestY ? .9 : 0;
  if (bestX) guideX.style.left = `${bestX[1]}px`;
  if (bestY) guideY.style.top = `${bestY[1]}px`;
  return inside({ ...at, x: at.x + (bestX ? bestX[0] : 0), y: at.y + (bestY ? bestY[0] : 0) });
}

/* The nearest place where a widget is clear of all the others. */
function nearest(wanted, others) {
  if (isFree(wanted, others)) return wanted;
  const across = [wanted.x, EDGE, tiles.clientWidth - EDGE - wanted.w], down = [wanted.y, EDGE, tiles.clientHeight - EDGE - wanted.h];
  for (const other of others) {
    across.push(other.x, other.x + other.w + GAP, other.x - GAP - wanted.w, other.x + other.w - wanted.w);
    down.push(other.y, other.y + other.h + GAP, other.y - GAP - wanted.h, other.y + other.h - wanted.h);
  }
  let best = null, least = Infinity;
  for (const x of across) for (const y of down) {
    const away = Math.hypot(x - wanted.x, y - wanted.y);
    if (away < least && isFree({ ...wanted, x, y }, others)) { best = { ...wanted, x, y }; least = away; }
  }
  return best;
}

/* Which widget the carried one is over: half covered, or with the pointer well inside it. */
function over(at, pointer, places, now) {
  let found = null, most = 0;
  for (const [tile, other] of places) {
    const share = Math.min(
      (Math.min(at.x + at.w, other.x + other.w) - Math.max(at.x, other.x)) / Math.min(at.w, other.w),
      (Math.min(at.y + at.h, other.y + other.h) - Math.max(at.y, other.y)) / Math.min(at.h, other.h));
    const pointed = pointer && Math.abs(pointer.x - other.x - other.w / 2) < other.w / 4 && Math.abs(pointer.y - other.y - other.h / 2) < other.h / 4;
    if (share < (tile === now ? .4 : .5) && !pointed) continue;
    const worth = share + (pointed ? 1 : 0);
    if (worth > most) { found = tile; most = worth; }
  }
  return found;
}

/* Two widgets in each other's place. They are not the same height here, so what hangs under one moves with it.
   Where that does not fit, the two trade corners and the others make way, each to the nearest free place. */
const trade = (a, b, places) => inColumns(a, b, places) || makingWay(a, b, places);
const fits = all => all.every((at, index) => onArea(at) && taken.every(other => clear(at, other, 0)) && all.slice(index + 1).every(other => clear(at, other)));

function makingWay(a, b, places) {
  const p = places.get(a), q = places.get(b), rest = [...places.keys()].filter(tile => tile !== a && tile !== b);
  const away = (at, from) => Math.hypot(at.x - from.x, at.y - from.y);
  const byHeight = [...rest].sort((m, n) => places.get(n).h - places.get(m).h);
  const byNearness = [...rest].sort((m, n) => away(places.get(m), p) + away(places.get(m), q) - away(places.get(n), p) - away(places.get(n), q));
  let best = null, least = Infinity;
  // From their left or right side, their top or bottom: whichever moves the others least.
  for (const right of [0, 1]) for (const bottom of [0, 1]) for (const order of [byNearness, [...byNearness].reverse(), byHeight]) {
    const corner = (at, to) => inside({ x: to.x + right * (to.w - at.w), y: to.y + bottom * (to.h - at.h), w: at.w, h: at.h });
    const next = new Map();
    let moved = 0;
    for (const tile of [a, b, ...order]) {
      const wanted = tile === a ? corner(p, q) : tile === b ? corner(q, p) : places.get(tile), at = nearest(wanted, [...next.values(), ...taken]);
      if (!at) { moved = Infinity; break; }
      next.set(tile, at);
      moved += away(at, wanted) * (tile === a || tile === b ? 3 : 1);
    }
    if (moved < least) { best = next; least = moved; }
  }
  return best;
}

function inColumns(a, b, places) {
  const done = new Map();
  const fill = slot => {
    if (done.has(slot)) return done.get(slot)[1];
    const home = places.get(slot), who = slot === a ? b : slot === b ? a : slot, own = places.get(who);
    const above = [...places].find(([tile, other]) => tile !== slot && Math.abs(other.x - home.x) < 1 && Math.abs(other.y + other.h + GAP - home.y) < 1);
    const on = above && fill(above[0]);
    const at = { x: home.x, y: on ? on.y + on.h + GAP : home.y, w: own.w, h: own.h };
    done.set(slot, [who, at]);
    return at;
  };
  for (const slot of places.keys()) fill(slot);
  const next = new Map(done.values()), all = [...next.values()];
  // Down, clear of what is above; then up again, if that went past the bottom.
  const settle = (order, move) => all.sort(order).forEach((at, index) => {
    for (let hit; (hit = all.slice(0, index).find(other => !clear(at, other)));) move(at, hit);
  });
  settle((p, q) => p.y - q.y, (at, hit) => { at.y = hit.y + hit.h + GAP; });
  for (const at of all) at.y = Math.min(at.y, tiles.clientHeight - EDGE - at.h);
  settle((p, q) => q.y + q.h - p.y - p.h, (at, hit) => { at.y = hit.y - GAP - at.h; });
  return fits(all) ? next : null;
}

for (const tile of onDesk) {
  let from = null, wait = 0, rest = 0;
  // Everything is worked out from where the widgets were when this one was picked up.
  const others = () => [...from.places].filter(([other]) => other !== tile);
  const layOut = next => { for (const [other] of others()) { other.at = (next || from.places).get(other); show(other, other.at); } };
  const place = at => {
    const free = nearest(at, [...others().map(([, other]) => other), ...taken]);
    return free || from.places.get(tile);
  };
  const mark = at => {
    landing.hidden = Math.hypot(at.x - tile.at.x, at.y - tile.at.y) < 2;
    landing.style.width = `${at.w}px`;
    landing.style.height = `${at.h}px`;
    show(landing, at);
  };
  const swap = () => {
    const next = from.over && trade(tile, from.over, from.places);
    from.next = next;
    if (next) { layOut(next); mark(next.get(tile)); }
  };
  const lift = event => {
    const box = tiles.getBoundingClientRect();
    from = { x: event.clientX, y: event.clientY, start: tile.at, places: new Map(shownTiles().map(other => [other, other.at])), over: null, next: null, box };
    tile.classList.add("held");
    tile.setPointerCapture(event.pointerId);
  };
  const drop = keep => {
    clearTimeout(wait);
    clearTimeout(rest);
    if (!from) return;
    // Let go over another widget, the two trade places at once.
    if (keep && from.over && !from.next) swap();
    if (!keep) layOut(null);
    tile.at = !keep ? from.start : from.next ? from.next.get(tile) : place(tile.at);
    from = null;
    tile.classList.remove("held");
    show(tile, tile.at);
    landing.hidden = true;
    guideX.style.opacity = guideY.style.opacity = 0;
  };
  tile.addEventListener("pointerdown", event => {
    if (event.button) return;
    // A finger has to rest on a widget first, so that swiping still scrolls the page.
    if (event.pointerType === "touch") rest = setTimeout(() => { lift(event); navigator.vibrate?.(12); }, 260);
    else lift(event);
  });
  tile.addEventListener("pointermove", event => {
    if (!from) {
      if (event.pointerType === "touch" && (Math.abs(event.movementX) > 4 || Math.abs(event.movementY) > 4)) clearTimeout(rest);
      return;
    }
    const x = event.clientX - from.x, y = event.clientY - from.y;
    if (Math.hypot(x, y) < 4 && tile.at === from.start) return;
    const list = others(), box = tiles.getBoundingClientRect();
    tile.at = snap(inside({ ...from.start, x: from.start.x + x, y: from.start.y + y }), list.map(([, other]) => other));
    show(tile, tile.at);
    const under = over(tile.at, { x: event.clientX - box.left, y: event.clientY - box.top }, list, from.over);
    if (under !== from.over) {
      clearTimeout(wait);
      if (from.next) { from.next = null; layOut(null); }
      from.over = under;
      if (under) wait = setTimeout(swap, HOLD);
    }
    mark(from.next ? from.next.get(tile) : under ? tile.at : place(tile.at));
  });
  tile.addEventListener("touchmove", event => { if (from) event.preventDefault(); }, { passive: false });
  tile.addEventListener("contextmenu", event => { if (from) event.preventDefault(); });
  tile.addEventListener("pointerup", () => drop(true));
  for (const end of ["pointercancel", "lostpointercapture"]) tile.addEventListener(end, () => drop(false));
  tile.addEventListener("keydown", event => {
    if (event.key === "Escape" && from) { event.stopPropagation(); drop(false); return; }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step || from) return;
    event.preventDefault();
    const places = new Map(shownTiles().map(other => [other, other.at]));
    const list = [...places].filter(([other]) => other !== tile), clearOf = [...list.map(([, other]) => other), ...taken];
    const to = inside({ ...tile.at, x: tile.at.x + step[0] * 24, y: tile.at.y + step[1] * 24 });
    if (isFree(to, clearOf)) { tile.at = to; show(tile, to); return; }
    // Another widget is in the way: the two trade places.
    const met = over({ ...tile.at, x: tile.at.x + step[0] * tile.at.w * .6, y: tile.at.y + step[1] * tile.at.h * .6 }, null, list.filter(([, other]) => !clear(to, other)), null)
      || list.find(([, other]) => !clear(to, other))?.[0];
    const next = met && trade(tile, met, places);
    if (next) for (const [other, at] of next) { other.at = at; show(other, at); }
  });
}
for (const choice of $$("[name=look]")) choice.addEventListener("change", () => { desk.dataset.look = choice.value; });
arrange();
let deskWide = innerWidth;
addEventListener("resize", () => { if (innerWidth !== deskWide) { deskWide = innerWidth; arrange(); } });

/* ------------------------------------------------------------ all the widgets, from the catalog WidBar reads too */

// Pictures of our own for the widgets we have them of; any other one shows its icon.
const gallery = {
  "weather": { card: "tile-weather", window: "window-weather", strips: ["strip-weather", "strip-weather-forecast"] },
  "calendar": { card: "tile-month", window: "window-calendar", strips: ["strip-calendar"] },
  "media-now-playing": { card: "tile-music", window: "window-media", strips: ["strip-media-bars", "strip-media-orbit"] },
  "system-metrics": { card: "tile-overview", window: "window-system", strips: ["strip-system", "strip-system-rings"] },
  "stock-watcher": { card: "tile-stocks", window: "window-stocks", strips: ["strip-stocks", "strip-stocks-list"] },
  "pomodoro-focus": { card: "tile-focus", window: "window-focus", strips: ["strip-focus"] },
  "shelf": { card: "tile-shelf", window: "window-shelf", strips: ["strip-shelf"] },
  "news": { card: "tile-news", window: "window-news", strips: ["strip-news"] },
  "multitool": { card: "tile-tools", window: "window-tools", strips: ["strip-tools"] },
  "sports-scores": { card: "tile-match", window: "window-sports", strips: ["strip-sports"] },
  "device-battery-control": { card: "tile-battery", window: "window-battery", strips: ["strip-battery"] }
};
// The catalog has whole addresses because WidBar downloads the icons itself; the page takes them from its own host.
const ownAsset = /^https?:\/\/(?:andelby\.github\.io\/widbar|(?:www\.)?widbar\.app)\/assets\/(.+)$/;
const store = id => `https://apps.microsoft.com/detail/${encodeURIComponent(id || "")}`;

const cards = $("#cards"), detail = $("#detail"), search = $("#search"), kinds = $("#kinds");
let widgets = [], kind = "all";

function icon(widget, size, name) {
  const image = new Image(size, size);
  if (name) image.className = name;
  image.alt = "";
  image.loading = "lazy";
  const file = String(widget.iconUrl).match(ownAsset)?.[1];
  image.src = !file ? widget.iconUrl : size <= 44 && smallIcons.includes(file) ? `${home}assets/site/icon-${file.split(".")[0]}.webp` : `${home}assets/${file}`;
  return image;
}

function showDetail(widget) {
  const own = gallery[widget.id];
  $(".detail-scene", detail).replaceChildren(pictures[own?.window] ? glass(own.window, say("The {name} widget, open", widget)) : icon(widget, 128, "big"));
  $("h2", detail).textContent = widget.name;
  $(".by", detail).textContent = say("By {name}", { name: widget.publisher || say("an independent developer") });
  $(".what", detail).textContent = say(widget.description || widget.summary || "");
  $(".detail-strip", detail).replaceChildren(...(own?.strips || []).filter(name => pictures[name]).map(name => {
    const strip = make("div");
    strip.append(picture(name, say("{name} on the taskbar", widget)));
    return strip;
  }));
  const link = $("a", detail);
  link.href = store(widget.storeProductId);
  link.textContent = say("Get {name}", widget);
  detail.showModal();
  detail.scrollTop = 0;
}
$(".close", detail).addEventListener("click", () => detail.close());
detail.addEventListener("click", event => { if (event.target === detail) detail.close(); });

function card(widget) {
  const item = make("li", "card"), scene = make("div", "card-scene scene"), words = make("div", "card-words"), own = gallery[widget.id];
  scene.append(pictures[own?.card] ? glass(own.card, "", true) : icon(widget, 104, "big"));
  const title = make("h3"), button = make("button", "", widget.name), get = make("a", "get", say("Get"));
  button.type = "button";
  button.addEventListener("click", () => showDetail(widget));
  title.append(button);
  get.href = store(widget.storeProductId);
  get.setAttribute("aria-label", say("Get {name} from the Microsoft Store", widget));
  words.append(icon(widget, 44), title, get, make("p", "", say(widget.summary || "")));
  item.append(scene, words);
  return item;
}

function list() {
  const plain = text => ` ${text.toLocaleLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim()}`;
  const words = search.value.split(/\s+/).map(word => plain(word).trim()).filter(Boolean);
  const having = start => widgets.filter(widget => {
    if (kind !== "all" && widget.category !== kind) return false;
    const text = plain([widget.name, widget.summary, widget.description, say(widget.summary || ""), say(widget.description || ""), told[`search/${widget.id}`], widget.publisher, ...(widget.tags || [])].join(" "));
    return words.every(word => text.includes(start + word));
  });
  // Words that begin like that; only when there are none, that text anywhere inside a word.
  const begin = having(" "), found = begin.length ? begin : having("");
  cards.replaceChildren(...found.map(card));
  $("#none").hidden = found.length > 0;
  $("#status").textContent = found.length === widgets.length ? say("{all} widgets, each one free on the Microsoft Store.", { all: widgets.length }) : say("{some} of {all} widgets.", { some: found.length, all: widgets.length });
}

fetch(`${home}catalog.json`, { cache: "no-cache" }).then(answer => {
  if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
  return answer.json();
}).then(catalog => {
  // The ones with pictures first, in the order of the gallery above; new ones follow.
  const order = Object.keys(gallery), rank = widget => (order.indexOf(widget.id) + 1) || 99;
  widgets = (catalog.widgets || []).slice().sort((a, b) => rank(a) - rank(b));
  const used = new Set(widgets.map(widget => widget.category));
  const names = [{ id: "all", name: say("All") }, ...(catalog.categories || []).filter(item => used.has(item.id)).sort((a, b) => a.order - b.order)];
  kinds.replaceChildren(...names.map(item => {
    const button = make("button", "", told[`kind/${item.name}`] || item.name);
    button.type = "button";
    button.setAttribute("aria-pressed", String(item.id === kind));
    button.addEventListener("click", () => {
      kind = item.id;
      for (const other of kinds.children) other.setAttribute("aria-pressed", String(other === button));
      list();
    });
    return button;
  }));
  list();
}).catch(error => {
  console.error(error);
  $("#status").textContent = say("The list cannot be loaded right now. Every widget is in WidBar too.");
  $(".find").hidden = true;
});
search.addEventListener("input", list);

/* ------------------------------------------------------------ asking for a widget */

const asks = [
  { words: say("Look at my Hevy workouts and my calendar. Tell me when to train next and what to work on."), joins: ["Hevy", "Google Calendar", "WidBar"], window: "asked-coach-0-flyout", strip: "asked-coach-1-taskbar", alt: say("The widget that was asked for: legs on Monday at 6:30 PM, advice written by the chat about the squat, the weight lifted each week in a chart, and the exercises for Monday") },
  { words: say("Every morning, read Todoist, Gmail and my calendar and tell me where to start."), joins: ["Todoist", "Gmail", "Google Calendar", "WidBar"], window: "asked-today-0-flyout", strip: "asked-today-1-taskbar", alt: say("The widget that was asked for: how many tasks, meetings and messages there are, a few lines written by the chat about the day, what to do first, taken from Todoist and Gmail, and the hours of the day from Google Calendar") },
  { words: say("Add up the receipts in my Gmail and check them against the budget I keep in Notion."), joins: ["Gmail", "Notion", "WidBar"], window: "asked-expenses-0-flyout", strip: "asked-expenses-1-taskbar", alt: say("The widget that was asked for: 337 euros of 600 in December, a few lines written by the chat, where the money goes, month by month, and the latest receipts") }
].filter(ask => pictures[ask.window] && pictures[ask.strip]);
const answer = $("#answer");
function drawAnswer(ask, button) {
  const strip = $(".strip", answer), opened = glass(ask.window, ask.alt, true);
  opened.classList.add("in");
  strip.replaceChildren(picture(ask.strip, "", true));
  $(".glass", answer)?.remove();
  answer.prepend(opened);
  for (const other of $$("#requests button")) other.setAttribute("aria-pressed", String(other === button));
}
$("#requests").append(...asks.map((ask, index) => {
  const button = make("button"), joins = make("span", "joins");
  // The plugins that take part, in a row: the last one is WidBar's.
  joins.append(...ask.joins.map(name => make("span", "", name)));
  button.append(make("span", "", ask.words), joins);
  button.type = "button";
  button.addEventListener("click", () => drawAnswer(ask, button));
  if (!index) queueMicrotask(() => drawAnswer(ask, button));
  return button;
}));

// The lists arrive after the page and move what is below them: a link to a section goes on to where the section is now.
let goal = null, leave = 0;
const toward = hash => {
  goal = hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
  clearTimeout(leave);
  leave = setTimeout(() => { goal = null; }, 5000);
};
for (const own of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(own, () => { goal = null; }, { passive: true, capture: true });
document.addEventListener("click", event => { const link = event.target.closest('a[href^="#"]'); if (link) toward(link.hash); });
toward(location.hash);
new ResizeObserver(() => goal?.scrollIntoView()).observe(document.body);

// The language that was picked is the one that opens the next time (theme.js).
for (const link of $$("#langs a")) link.addEventListener("click", () => {
  try { localStorage.setItem("lang", link.hreflang.toLowerCase()); } catch { /* storage can be off */ }
});

// A phone cannot install WidBar, but it can pass the link on.
const send = $("#send");
if (navigator.share && matchMedia("(hover: none) and (max-width: 760px)").matches) {
  send.hidden = false;
  send.addEventListener("click", () => navigator.share({ title: "WidBar", url: "https://widbar.app/" }).catch(() => { /* closed without choosing */ }));
}

/* ------------------------------------------------------------ the versions */

// "(#12)" at the end of a line is a report on GitHub that the version solved.
function line(text) {
  const parts = [];
  for (const piece of text.split(/(\(#\d+\))/)) {
    const issue = piece.match(/^\(#(\d+)\)$/);
    if (!issue) { parts.push(piece); continue; }
    const link = make("a", "", say("Asked on GitHub, #{number}", { number: issue[1] }));
    link.href = `https://github.com/andelby/widbar/issues/${issue[1]}`;
    parts.push(link);
  }
  return parts;
}

fetch(`${home}changelog.json`, { cache: "no-cache" }).then(answer => {
  if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
  return answer.json();
}).then(versions => {
  const FIRST = 4, older = $("#older");
  $("#versions").replaceChildren(...versions.map((version, index) => {
    const item = make("li"), head = make("div"), body = make("div"), text = make("p");
    const name = version.version.replace(/(\.0)+$/, "") || version.version;
    head.append(make("h3", "", version.title ? say(version.title) : say("Version {name}", { name })));
    const day = new Date(`${version.date}T12:00:00`).toLocaleDateString(root.lang === "en" ? "en-US" : root.lang, { day: "numeric", month: "long", year: "numeric" });
    head.append(make("p", "when", version.title ? say("Version {name}, {day}", { name, day }) : day));
    text.append(...line(say(version.text)));
    body.append(text);
    if (version.more?.length) {
      const more = make("ul");
      for (const entry of version.more) { const row = make("li"); row.append(...line(say(entry))); more.append(row); }
      body.append(more);
    }
    item.append(head, body);
    item.hidden = index >= FIRST;
    return item;
  }));
  older.hidden = versions.length <= FIRST;
  older.addEventListener("click", () => {
    const hidden = $$("#versions > li[hidden]");
    for (const item of hidden) item.hidden = false;
    older.hidden = true;
    hidden[0].tabIndex = -1;
    hidden[0].focus({ preventScroll: true });
  });
}).catch(error => {
  console.error(error);
  const link = make("a", "", say("Every version is on GitHub"));
  link.href = "https://github.com/andelby/widbar/releases";
  $("#versions").replaceWith(link);
});
