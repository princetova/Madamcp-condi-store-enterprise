const menuButton = document.querySelector(".menu-toggle");
const siteNav = document.querySelector("#site-nav");

if (menuButton && siteNav) {
  const mobile = window.matchMedia("(max-width: 42rem)");
  menuButton.closest(".header-inner").classList.add("has-menu");

  function setMenuOpen(isOpen) {
    siteNav.classList.toggle("is-open", isOpen);
    menuButton.setAttribute("aria-expanded", String(isOpen));
  }

  function syncMenu() {
    menuButton.hidden = !mobile.matches;
    setMenuOpen(false);
  }

  menuButton.addEventListener("click", () => {
    setMenuOpen(menuButton.getAttribute("aria-expanded") === "false");
  });

  siteNav.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menuButton.getAttribute("aria-expanded") === "true") {
      setMenuOpen(false);
      menuButton.focus();
    }
  });

  mobile.addEventListener("change", syncMenu);
  syncMenu();
}
