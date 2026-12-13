function addProductReference(list, label, url) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = url;
  link.textContent = label;
  item.append(link);
  list.append(item);
  return item;
}

function renderVariety({ name, photo, note, href, cta }) {
  const card = document.createElement("li");
  card.className = "variety-card";
  if (photo) {
    const image = document.createElement("img");
    image.src = photo;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    card.append(image);
  }

  const copy = document.createElement("div");
  copy.className = "variety-copy";
  const title = document.createElement("h3");
  title.textContent = name;
  const description = document.createElement("p");
  description.textContent = note;
  const link = document.createElement("a");
  link.href = href;
  link.textContent = cta;
  link.setAttribute("aria-label", `${cta} for ${name}`);
  copy.append(title, description, link);
  card.append(copy);
  return card;
}

function showProductArtwork(product, story) {
  const stage = document.querySelector(".product-stage");
  const pack = document.querySelector("#product-photo");
  const serving = document.querySelector("#serving-photo");
  const caption = document.querySelector("#stage-caption");
  const switcher = document.querySelector(".stage-switch");
  stage.dataset.category = product.category;
  document.querySelector("#stage-word").textContent = story.word;
  pack.src = `assets/images/products/stage/${encodeURIComponent(product.id)}.webp`;
  pack.alt = `Package reference for ${product.name}`;

  if (story.art) {
    const choices = [...switcher.querySelectorAll("button")];
    serving.src = `assets/images/varieties/${story.art}-editorial.webp`;
    serving.alt = story.art === "pasta" ? "Illustration of spaghetti twirled on a fork" : "Illustration of tomatoes and purée";
    function showView(view) {
      pack.hidden = view !== "product";
      serving.hidden = view !== "serving";
      caption.textContent = view === "product" ? "Package shown" : "Serving illustration";
      for (const button of choices) {
        button.setAttribute("aria-pressed", String(button.dataset.view === view));
      }
    }
    for (const button of choices) {
      button.addEventListener("click", () => showView(button.dataset.view));
    }
    switcher.hidden = false;
    showView("serving");
  }
}

function populateProductStory(product, story, catalogue, research, category) {
  document.title = `${product.name} | Madamcp Condi-Store Enterprise`;
  document.querySelector("#product-name").textContent = product.name;
  const categoryLink = document.querySelector("#product-category");
  categoryLink.textContent = category?.name ?? "Shop";
  categoryLink.href = `shop.html?category=${encodeURIComponent(product.category)}`;
  categoryLink.hidden = false;
  const details = {
    "product-maker": story.maker,
    "product-description": story.intro,
    "product-origin": story.origin,
    "pack-origin": story.pack,
    "product-nutrition": story.nutrition,
    "product-use": story.use,
  };
  for (const [id, content] of Object.entries(details)) {
    const element = document.getElementById(id);
    element.textContent = content;
    element.hidden = !content;
  }
  document.querySelector("#product-availability").hidden = product.availability !== "enquiry";
  showProductArtwork(product, story);

  const styles = document.querySelector("#product-styles");
  for (const [name, note] of story.styles) {
    const detail = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = name;
    const copy = document.createElement("p");
    copy.textContent = note;
    detail.append(summary, copy);
    styles.append(detail);
  }

  const varietyList = document.querySelector("#product-varieties");
  for (const id of story.related) {
    const related = catalogue.find(item => item.id === id);
    if (!related) continue;
    varietyList.append(renderVariety({
      name: related.name,
      photo: related.image,
      note: research.entries[id].intro,
      href: `product.html?id=${encodeURIComponent(id)}`,
      cta: "View in shop",
    }));
  }

  const references = document.querySelector("#product-reference-links");
  for (const id of story.refs) {
    const [label, url] = research.sources[id];
    addProductReference(references, label, url);
  }
  const example = research.licensed[story.example];
  if (example) {
    const filePage = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(example.file.replaceAll(" ", "_"))}`;
    varietyList.append(renderVariety({
      name: example.title,
      photo: `assets/images/varieties/${example.image}.webp`,
      note: example.note,
      href: filePage,
      cta: "See photo and credit",
    }));
    const credit = addProductReference(references, example.credit, filePage);
    const license = document.createElement("a");
    license.href = example.license;
    license.textContent = "Licence";
    credit.append(" · ", license);
  }
}

function bindProductCart(product) {
  const status = document.querySelector("#product-status");
  const input = document.querySelector("#product-quantity");
  const down = document.querySelector("#quantity-down");
  const up = document.querySelector("#quantity-up");

  function normaliseQuantity(value) {
    return Number.isFinite(value) ? Math.min(99, Math.max(1, Math.trunc(value))) : 1;
  }
  function setQuantity(value) {
    const quantity = normaliseQuantity(value);
    input.value = String(quantity);
    down.disabled = quantity <= 1;
    up.disabled = quantity >= 99;
    return quantity;
  }
  down.addEventListener("click", () => setQuantity(input.valueAsNumber - 1));
  up.addEventListener("click", () => setQuantity(input.valueAsNumber + 1));
  input.addEventListener("change", () => setQuantity(input.valueAsNumber));
  setQuantity(1);

  document.querySelector("#add-product").addEventListener("click", () => {
    const quantity = setQuantity(input.valueAsNumber);
    const cart = readCart();
    const total = (cart.get(product.id) ?? 0) + quantity;
    if (total > 99) {
      status.textContent = "The cart can hold up to 99 of this item.";
      return;
    }
    cart.set(product.id, total);
    status.textContent = saveCart(cart)
      ? `${quantity} × ${product.name} added to your cart. Cart quantity: ${total}.`
      : "The cart could not be saved in this browser.";
  });
}

async function showProductDetails() {
  const error = document.querySelector("#product-error");
  const id = new URLSearchParams(location.search).get("id");
  try {
    const [products, categories, research] = await Promise.all([
      loadCatalogueFile("products"),
      loadCatalogueFile("categories"),
      loadCatalogueFile("product-stories"),
    ]);
    const product = products.find(item => item.id === id);
    if (!product) {
      error.textContent = "This product could not be found.";
      return;
    }
    const story = research.entries[id];
    const category = categories.find(item => item.id === product.category);
    populateProductStory(product, story, products, research, category);
    bindProductCart(product);
    document.querySelector("#product-detail").hidden = false;
  } catch (failure) {
    console.error(failure);
    error.textContent = "The product could not load. Try reloading this page.";
  }
}

showProductDetails();
