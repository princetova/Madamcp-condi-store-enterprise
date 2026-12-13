const filterForm = document.querySelector("#catalogue-filters");
const searchInput = document.querySelector("#search");
const categorySelect = document.querySelector("#category");
const productList = document.querySelector("#products");
const categoryPhoto = document.querySelector("#category-photo");
const catalogueStatus = document.querySelector("#catalogue-status");

async function loadCatalogueFile(file) {
  const response = await fetch(`data/${file}.json`);
  if (!response.ok) throw new Error(`Could not load ${file}`);
  return response.json();
}

async function startCatalogue() {
  catalogueStatus.textContent = "Loading products…";
  try {
    const [categories, products] = await Promise.all([
      loadCatalogueFile("categories"),
      loadCatalogueFile("products"),
    ]);
    const categoryImages = new Map(categories.filter(item => item.image).map(item => [item.id, item.image]));
    const categoryNames = new Map(categories.map(({ id, name }) => [id, name]));
    for (const [id, name] of categoryNames) {
      categorySelect.add(new Option(name, id));
    }

    const params = new URLSearchParams(location.search);
    const initialCategory = params.get("category");
    if (categoryNames.has(initialCategory)) categorySelect.value = initialCategory;
    searchInput.value = params.get("q") ?? "";

    function showProducts() {
      const query = searchInput.value.trim().toLowerCase();
      const selectedCategory = categorySelect.value;
      const image = categoryImages.get(selectedCategory);
      categoryPhoto.hidden = !image;
      if (image) categoryPhoto.src = image;
      else categoryPhoto.removeAttribute("src");

      const matches = products.filter(({ name, category }) => {
        const matchesCategory = !selectedCategory || category === selectedCategory;
        return matchesCategory && name.toLowerCase().includes(query);
      });

      const cards = matches.map(({ id, name, category, availability, image, imageSources }) => {
        const card = document.createElement("li");
        card.className = "product-card";
        const productLink = document.createElement("a");
        productLink.className = "product-card-link";
        productLink.href = `product.html?id=${encodeURIComponent(id)}`;

        const titleId = `shop-title-${id}`;
        productLink.setAttribute("aria-labelledby", titleId);
        if (image) {
          const imageFrame = document.createElement("div");
          imageFrame.className = "product-card-image";
          const photo = document.createElement("img");
          photo.alt = "";
          photo.loading = "lazy";
          photo.decoding = "async";
          photo.sizes = "(max-width: 520px) 45vw, (max-width: 850px) 32vw, 270px";
          if (imageSources) photo.srcset = imageSources;
          photo.src = image;
          imageFrame.append(photo);
          productLink.append(imageFrame);
        }

        const details = document.createElement("div");
        details.className = "product-card-details";
        const label = document.createElement("p");
        label.className = "product-card-category";
        label.textContent = categoryNames.get(category) ?? "";
        const title = document.createElement("h2");
        title.id = titleId;
        title.textContent = name;
        details.append(label, title);
        if (availability === "enquiry") {
          const note = document.createElement("p");
          note.className = "availability-note";
          note.textContent = "Ask about availability";
          details.append(note);
        }
        const arrow = document.createElement("span");
        arrow.className = "product-card-arrow";
        arrow.textContent = "↗︎";
        arrow.setAttribute("aria-hidden", "true");
        details.append(arrow);
        productLink.append(details);
        card.append(productLink);
        return card;
      });

      productList.replaceChildren(...cards);
      const count = matches.length;
      if (count > 0) {
        catalogueStatus.textContent = `${count} ${count === 1 ? "product" : "products"}`;
      } else if (query) {
        catalogueStatus.textContent = "No products match your search.";
      } else {
        catalogueStatus.textContent = "No products are listed in this category yet.";
      }
    }

    filterForm.hidden = false;
    filterForm.addEventListener("submit", (event) => event.preventDefault());
    searchInput.addEventListener("input", showProducts);
    categorySelect.addEventListener("change", showProducts);
    showProducts();
  } catch (error) {
    catalogueStatus.textContent = "The catalogue could not load. Open the site through Live Server during development, or try reloading the page.";
    console.error(error);
  }
}

if (filterForm) startCatalogue();
