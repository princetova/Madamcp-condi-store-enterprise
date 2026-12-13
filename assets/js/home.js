const sceneControls = document.querySelector(".scene-controls");
const scenes = [...document.querySelectorAll("[data-scene]")];
const sceneButtons = [...sceneControls.querySelectorAll("[aria-pressed]")];
const sceneStatus = document.querySelector("#scene-status");
const motionAllowed = window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)");

const heroGallery = document.querySelector("#hero-gallery");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const ticker = document.querySelector(".ticker-zone");
let activeScene = 0;
let sceneTimer;
let heroInView = true;

function selectScene(index, announce = false) {
  activeScene = index;
  scenes.forEach((scene, sceneIndex) => {
    const active = sceneIndex === index;
    scene.hidden = !active;
    sceneButtons[sceneIndex].setAttribute("aria-pressed", String(active));
  });
  if (announce) sceneStatus.textContent = `${sceneButtons[index].textContent} selected`;
}

function scheduleScene() {
  window.clearTimeout(sceneTimer);
  if (reduceMotion.matches || document.hidden || !heroInView
      || heroGallery.contains(document.activeElement)) return;
  sceneTimer = window.setTimeout(() => {
    selectScene((activeScene + 1) % scenes.length);
    scheduleScene();
  }, 4000);
}

function syncMotionPreference() {
  ticker.classList.toggle("is-animated", !reduceMotion.matches);
  scheduleScene();
}

sceneControls.hidden = false;
sceneButtons.forEach((button, index) => {
  button.addEventListener("click", () => {
    selectScene(index, true);
    scheduleScene();
  });
});
heroGallery.addEventListener("focusin", scheduleScene);
heroGallery.addEventListener("focusout", () => window.setTimeout(scheduleScene, 0));
document.addEventListener("visibilitychange", scheduleScene);
reduceMotion.addEventListener("change", syncMotionPreference);
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(([entry]) => {
    heroInView = entry.isIntersecting;
    scheduleScene();
  });
  observer.observe(heroGallery);
}
syncMotionPreference();

for (const scene of scenes) {
  scene.addEventListener("pointermove", event => {
    if (!motionAllowed.matches || event.pointerType !== "mouse") return;
    const bounds = scene.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    scene.style.setProperty("--move-x", `${x * 17}px`);
    scene.style.setProperty("--move-y", `${y * 12}px`);
    scene.style.setProperty("--tilt", `${x * 11}deg`);
    scene.style.setProperty("--art-x", `${x * -12}px`);
    scene.style.setProperty("--art-y", `${y * -10}px`);
  });
  scene.addEventListener("pointerleave", () => {
    for (const prop of ["--move-x", "--move-y", "--tilt", "--art-x", "--art-y"]) {
      scene.style.removeProperty(prop);
    }
  });
}

for (const button of document.querySelectorAll("[data-meal]")) {
  const productIds = button.dataset.meal.split(" ");
  const status = button.closest(".meal-card").querySelector(".meal-status");
  button.hidden = false;
  button.addEventListener("click", () => {
    const cart = readCart();
    if (productIds.some(id => (cart.get(id) ?? 0) >= 99)) {
      status.textContent = "An item in this selection has already reached the cart limit.";
      return;
    }
    for (const id of productIds) {
      cart.set(id, (cart.get(id) ?? 0) + 1);
    }
    status.textContent = saveCart(cart)
      ? "One of each item was added to your cart."
      : "The cart could not be saved in this browser.";
  });
}
