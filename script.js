const THEME_KEY = "jl-portfolio-theme";
const themeToggles = document.querySelectorAll("[data-theme-toggle]");

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const next = theme === "dark" ? "light" : "dark";
  themeToggles.forEach((button) => {
    button.setAttribute("aria-pressed", String(theme === "dark"));
    button.setAttribute("aria-label", `Switch to ${next} theme`);
    const label = button.querySelector(".theme-toggle-text");
    if (label) label.textContent = next.charAt(0).toUpperCase() + next.slice(1);
  });
}

function setTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (e) {}
  applyTheme(theme);
}

applyTheme(currentTheme());

themeToggles.forEach((button) => {
  button.addEventListener("click", (event) => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    const canReveal =
      typeof document.startViewTransition === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!canReveal) {
      setTheme(next);
      return;
    }
    const x = event.clientX || button.getBoundingClientRect().left + button.offsetWidth / 2;
    const y = event.clientY || button.getBoundingClientRect().top + button.offsetHeight / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(() => setTheme(next));
    transition.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 650, easing: "cubic-bezier(0.16, 1, 0.3, 1)", pseudoElement: "::view-transition-new(root)" }
      );
    });
  });
});

window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
  try {
    if (localStorage.getItem(THEME_KEY)) return;
  } catch (e) {}
  applyTheme(event.matches ? "dark" : "light");
});

const nav = document.getElementById("nav");
const menuBtn = document.getElementById("menuBtn");

function setMenu(open) {
  nav.classList.toggle("is-open", open);
  menuBtn.setAttribute("aria-expanded", String(open));
  menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}

menuBtn.addEventListener("click", () => setMenu(!nav.classList.contains("is-open")));

nav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => setMenu(false));
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setMenu(false);
});

const navLinks = [...nav.querySelectorAll("a")];
const sections = navLinks.map((link) => document.querySelector(link.getAttribute("href"))).filter(Boolean);

const sectionObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      navLinks.forEach((link) => {
        link.classList.toggle("is-active", link.getAttribute("href") === `#${entry.target.id}`);
      });
    });
  },
  { rootMargin: "-45% 0px -45% 0px", threshold: 0.01 }
);

sections.forEach((section) => sectionObserver.observe(section));

// Deck order: front card first. Next pulls the back card forward; Previous pushes the front card to the back.
function pullFromBack(order) {
  return [order[order.length - 1], ...order.slice(0, -1)];
}

function pushToBack(order) {
  return [...order.slice(1), order[0]];
}

function selfCheck() {
  const a = pullFromBack([0, 1, 2]).join();
  const b = pushToBack([0, 1, 2]).join();
  if (a !== "2,0,1" || b !== "1,2,0") throw new Error("deck order");
  if (pullFromBack(pushToBack([0, 1])).join() !== "0,1") throw new Error("deck round trip");
}

selfCheck();

const deck = document.getElementById("deck");
const cards = [...deck.querySelectorAll(".card")];
const status = document.querySelector("[data-status]");
const work = document.getElementById("work");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let order = cards.map((_, i) => i);
if (location.hash === "#pastry") order = pullFromBack(order);
let busy = false;

function place() {
  order.forEach((cardIndex, pos) => {
    const card = cards[cardIndex];
    const front = pos === 0;
    card.style.setProperty("--pos", pos);
    card.style.zIndex = cards.length - pos;
    card.classList.toggle("is-front", front);
    card.toggleAttribute("inert", !front);
    card.setAttribute("aria-hidden", String(!front));
  });
  const front = cards[order[0]];
  status.querySelector("[data-count]").textContent =
    `${String(order[0] + 1).padStart(2, "0")} / ${String(cards.length).padStart(2, "0")}`;
  status.querySelector("[data-name]").textContent = `, ${front.querySelector("h3").textContent}`;
}

function sizeDeck() {
  cards.forEach((card) => (card.style.height = "auto"));
  const tallest = Math.max(...cards.map((card) => card.offsetHeight));
  cards.forEach((card) => (card.style.height = ""));
  deck.style.height = `${tallest + parseFloat(getComputedStyle(deck).paddingTop)}px`;
}

function animate(card, className, vars) {
  Object.entries(vars).forEach(([name, value]) => card.style.setProperty(name, value));
  card.style.zIndex = cards.length + 1;
  card.classList.add(className);
  return new Promise((resolve) => {
    card.addEventListener(
      "animationend",
      () => {
        card.classList.remove(className);
        resolve();
      },
      { once: true }
    );
  });
}

async function go(delta) {
  if (busy || cards.length < 2) return;
  busy = true;
  const last = order.length - 1;
  if (reduceMotion.matches) {
    order = delta > 0 ? pullFromBack(order) : pushToBack(order);
    place();
  } else if (delta > 0) {
    const card = cards[order[last]];
    const done = animate(card, "is-pulling", { "--from": last });
    order = pullFromBack(order);
    place();
    card.style.zIndex = cards.length + 1;
    await done;
    place();
  } else {
    const card = cards[order[0]];
    const done = animate(card, "is-pushing", { "--to": last });
    order = pushToBack(order);
    place();
    card.style.zIndex = cards.length + 1;
    await done;
    place();
  }
  busy = false;
}

work.querySelector("[data-prev]").addEventListener("click", () => go(-1));
work.querySelector("[data-next]").addEventListener("click", () => go(1));

work.addEventListener("keydown", (event) => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key === "ArrowRight") {
    event.preventDefault();
    go(1);
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    go(-1);
  }
});

let swipeX = null;
deck.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  swipeX = event.clientX;
});
deck.addEventListener("pointerup", (event) => {
  if (swipeX == null) return;
  const delta = event.clientX - swipeX;
  swipeX = null;
  if (Math.abs(delta) < 48) return;
  go(delta < 0 ? 1 : -1);
});
deck.addEventListener("pointercancel", () => {
  swipeX = null;
});

place();
sizeDeck();
window.addEventListener("resize", sizeDeck);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizeDeck);
