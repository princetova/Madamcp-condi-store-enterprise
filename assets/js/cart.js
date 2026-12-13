const cartStorageKey = "madamcp-cart";

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(cartStorageKey) ?? "{}");
    return new Map(Object.entries(saved).filter(([, quantity]) =>
      Number.isInteger(quantity) && quantity >= 1 && quantity <= 99
    ));
  } catch {
    return new Map();
  }
}

function saveCart(cart) {
  try {
    localStorage.setItem(cartStorageKey, JSON.stringify(Object.fromEntries(cart)));
    window.dispatchEvent(new Event("madamcp-cart-change"));
    return true;
  } catch {
    return false;
  }
}

function refreshCartBadges(animate = false) {
  const count = [...readCart().values()].reduce((sum, quantity) => sum + quantity, 0);
  const label = count === 1 ? "Cart, 1 item" : `Cart, ${count} items`;
  for (const badge of document.querySelectorAll(".cart-badge")) {
    const changed = badge.dataset.count !== String(count);
    badge.dataset.count = String(count);
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.hidden = count === 0;
    badge.parentElement.setAttribute("aria-label", label);
    if (animate && changed && count && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      badge.getAnimations().forEach(animation => animation.cancel());
      badge.animate([{ transform: "scale(.76)" }, { transform: "scale(1.14)", offset: .55 }, { transform: "scale(1)" }], {
        duration: 240,
        easing: "ease-out",
      });
    }
  }
}

if (document.querySelector(".cart-badge")) {
  refreshCartBadges();
  window.addEventListener("madamcp-cart-change", () => refreshCartBadges(true));
  window.addEventListener("pageshow", () => refreshCartBadges());
  window.addEventListener("storage", event => {
    if (event.key === cartStorageKey || event.key === null) refreshCartBadges(true);
  });
}

class OrderSubmissionError extends Error {}

async function showCart() {
  const list = document.querySelector("#cart-items");
  const status = document.querySelector("#cart-status");
  const form = document.querySelector("#order-form");
  const submit = document.querySelector("#request-order");
  const phoneInput = document.querySelector("#customer-phone");
  const commentInput = document.querySelector("#special-request");
  const feedback = document.querySelector("#order-feedback");
  const receipt = document.querySelector("#order-receipt");
  let items = [];
  let submitting = false;
  let attempt;

  let products;
  try {
    products = await loadCatalogueFile("products");
  } catch {
    status.textContent = "The cart could not load. Try reloading this page.";
    return;
  }

  function render(focusId) {
    const cart = readCart();
    items = products.filter(({ id }) => cart.has(id))
      .map(product => ({ ...product, quantity: cart.get(product.id) }));
    status.textContent = items.length ? "" : "Your cart is empty. You can still send a special request below.";
    if (submitting) submit.disabled = true;

    let focusTarget;
    const rows = items.map(({ id, name, quantity, image, imageSources }) => {
      const row = document.createElement("li");
      const productLink = document.createElement("a");
      productLink.href = `product.html?id=${encodeURIComponent(id)}`;
      productLink.className = "cart-product";
      if (image) {
        const photo = document.createElement("img");
        photo.className = "cart-thumbnail";
        photo.alt = "";
        photo.width = 54;
        photo.height = 54;
        photo.loading = "lazy";
        photo.decoding = "async";
        photo.sizes = "54px";
        if (imageSources) photo.srcset = imageSources;
        photo.src = image;
        productLink.append(photo);
      }
      const nameLabel = document.createElement("span");
      nameLabel.textContent = name;
      productLink.append(nameLabel);

      const label = document.createElement("label");
      label.textContent = "Quantity ";
      const input = document.createElement("input");
      input.type = "number";
      input.min = "1";
      input.max = "99";
      input.value = String(quantity);
      input.setAttribute("aria-label", `${name} quantity`);
      input.addEventListener("change", () => {
        const value = input.valueAsNumber;
        if (!Number.isInteger(value) || value < 1 || value > 99) {
          input.value = String(quantity);
          status.textContent = "Enter a whole number from 1 to 99.";
          return;
        }
        update(id, value);
      });
      label.append(input);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${name}`);
      remove.addEventListener("click", () => update(id, 0));

      if (id === focusId) focusTarget = input;
      row.append(productLink, label, remove);
      return row;
    });
    list.replaceChildren(...rows);
    if (focusId && focusTarget) focusTarget.focus();
  }

  function update(id, quantity) {
    const cart = readCart();
    if (quantity === 0) cart.delete(id);
    else cart.set(id, quantity);
    const saved = saveCart(cart);
    render(quantity ? id : undefined);
    if (quantity === 0) document.querySelector(".cart-actions a").focus();
    if (!saved) status.textContent = "The cart could not be saved in this browser.";
  }

  function makeRequestId() {
    return [...crypto.getRandomValues(new Uint8Array(16))]
      .map(byte => byte.toString(16).padStart(2, "0")).join("");
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitting) return;
    const request = {
      phone: phoneInput.value.trim(),
      specialRequest: commentInput.value.trim(),
      items: items.map(({ id, quantity }) => ({ id, quantity })),
      website: form.elements.website.value,
    };
    if (!request.items.length && !request.specialRequest) {
      feedback.textContent = "Add an item or tell us what you are looking for.";
      commentInput.focus();
      return;
    }
    const fingerprint = JSON.stringify(request);
    if (attempt?.fingerprint !== fingerprint) {
      attempt = { fingerprint, id: makeRequestId() };
    }
    submitting = true;
    submit.disabled = true;
    submit.textContent = "Submitting…";
    feedback.textContent = "";
    form.setAttribute("aria-busy", "true");
    phoneInput.readOnly = true;
    commentInput.readOnly = true;

    try {
      const response = await fetch("api/orders.php", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ ...request, requestId: attempt.id }),
      });
      const result = await response.json().catch(() => null);
      const isLocalPreview = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
      if (!result && (isLocalPreview || [404, 405, 501].includes(response.status))) {
        throw new OrderSubmissionError(isLocalPreview
          ? "This preview server cannot process orders. Run the site on PHP with the checkout configuration."
          : "Online orders are temporarily unavailable. Please contact the shop directly.");
      }
      if (!result) throw new OrderSubmissionError("");
      const validWhatsappUrl = typeof result.whatsappUrl === "string"
        && result.whatsappUrl.startsWith("https://wa.me/2347039395495?text=");
      if (!response.ok || typeof result.reference !== "string"
        || !/^MC-[A-F0-9]{10}$/.test(result.reference) || !validWhatsappUrl) {
        if (response.status === 409) attempt = undefined;
        throw new OrderSubmissionError(typeof result.error === "string" ? result.error : "");
      }

      const currentCart = readCart();
      for (const { id, quantity } of request.items) {
        const remaining = (currentCart.get(id) ?? 0) - quantity;
        if (remaining > 0) currentCart.set(id, remaining);
        else currentCart.delete(id);
      }
      saveCart(currentCart);
      render();
      if (!items.length) status.textContent = "";
      form.reset();
      form.hidden = true;
      document.querySelector("#order-reference").textContent = result.reference;
      document.querySelector("#continue-whatsapp").href = result.whatsappUrl;
      receipt.hidden = false;
      receipt.focus();
      window.location.assign(result.whatsappUrl);
    } catch (error) {
      feedback.textContent = error instanceof OrderSubmissionError && error.message
        ? error.message
        : "We couldn’t confirm submission. Your cart is still here. Please try again.";
    } finally {
      submitting = false;
      submit.disabled = false;
      submit.textContent = "Submit order in WhatsApp";
      form.removeAttribute("aria-busy");
      phoneInput.readOnly = false;
      commentInput.readOnly = false;
    }
  });
  render();
  form.hidden = false;
  window.addEventListener("storage", event => {
    if (event.key === cartStorageKey || event.key === null) render();
  });
}

if (document.querySelector("#cart-items")) showCart();
