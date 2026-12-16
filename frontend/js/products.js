/* Hero posters, categories, shelves, and product search */

// Same origin when served by Express (localhost:3000 or deployed domain);
// only fall back to :3000 when opened via file:// or a local dev server (e.g. Live Server :5500)
const isProductsDevServer =
  window.location.protocol === 'file:' ||
  ((window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port !== '' &&
    window.location.port !== '3000');

const PRODUCTS_API_URL = isProductsDevServer
  ? window.location.hostname === '127.0.0.1'
    ? 'http://127.0.0.1:3000'
    : 'http://localhost:3000'
  : '';

// Store data loaded from backend
let allProducts = [];
let allCategories = [];
let allPosters = [];
let activePosterIndex = 0;
let posterTimerId = null;

let selectedCategory = 'All';
let currentSearch = '';
let currentSort = 'featured';

// DOM elements
const heroBannerEl = document.getElementById('hero-banner');
const heroBadgeEl = document.getElementById('hero-badge');
const heroTitleEl = document.getElementById('hero-title');
const heroSubtitleEl = document.getElementById('hero-subtitle');
const heroCtaBtnEl = document.getElementById('hero-cta-btn');
const heroDotsEl = document.getElementById('hero-dots');
const heroPrevBtnEl = document.getElementById('hero-prev-btn');
const heroNextBtnEl = document.getElementById('hero-next-btn');
const trustStripEl = document.getElementById('trust-strip');

const categoryTilesEl = document.getElementById('category-tiles');
const shelvesContainerEl = document.getElementById('shelves-container');
const filteredSectionEl = document.getElementById('filtered-section');
const productGridEl = document.getElementById('product-grid');
const productsHeadingEl = document.getElementById('products-heading');
const productCountEl = document.getElementById('product-count');
const catalogMessageEl = document.getElementById('catalog-message');
const backToHomeBtnEl = document.getElementById('back-to-home-btn');
const searchFormEl = document.getElementById('search-form');
const searchInputEl = document.getElementById('search-input');
const catalogAreaEl = document.getElementById('catalog-area');
const sortSelectEl = document.getElementById('sort-select');

// ------------------------------------------------------------
// 1. Hero Poster Slider (Loaded from /api/posters)
// ------------------------------------------------------------
async function loadHeroPosters() {
  try {
    const res = await fetch(PRODUCTS_API_URL + '/api/posters');
    if (!res.ok) return;
    allPosters = await res.json();
    if (allPosters.length === 0) return;

    buildHeroDots();
    renderHeroSlide(0);
  } catch (error) {
    console.error('Poster load error:', error);
  }
}

function buildHeroDots() {
  const dots = allPosters.map((p, idx) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'hero-dot';
    dot.setAttribute('aria-label', 'Show poster ' + (idx + 1));
    dot.addEventListener('click', () => {
      renderHeroSlide(idx);
    });
    return dot;
  });

  heroDotsEl.replaceChildren(...dots);
}

function renderHeroSlide(index) {
  if (allPosters.length === 0) return;
  activePosterIndex = (index + allPosters.length) % allPosters.length;
  const poster = allPosters[activePosterIndex];

  heroBannerEl.style.backgroundImage = "url('" + poster.image + "')";
  heroBannerEl.className =
    'hero-banner ' + (poster.theme === 'dark' ? 'hero-theme-dark' : 'hero-theme-light');

  heroBadgeEl.textContent = poster.badge;
  heroTitleEl.textContent = poster.title;
  heroSubtitleEl.textContent = poster.subtitle;
  heroCtaBtnEl.textContent = poster.ctaText;

  heroCtaBtnEl.onclick = () => {
    if (poster.targetCategory && poster.targetCategory !== 'All') {
      openCategoryView(poster.targetCategory);
    } else {
      catalogAreaEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Only toggle active class instead of recreating dot buttons
  const dotButtons = heroDotsEl.querySelectorAll('.hero-dot');
  dotButtons.forEach((dot, idx) => {
    dot.classList.toggle('active', idx === activePosterIndex);
  });
}

heroPrevBtnEl.addEventListener('click', () => {
  renderHeroSlide(activePosterIndex - 1);
});

heroNextBtnEl.addEventListener('click', () => {
  renderHeroSlide(activePosterIndex + 1);
});

// ------------------------------------------------------------
// 3. Load Store Features Strip (from /api/features)
// ------------------------------------------------------------
async function loadFeaturesStrip() {
  try {
    const res = await fetch(PRODUCTS_API_URL + '/api/features');
    if (!res.ok) return;
    const features = await res.json();

    const items = features.map((feat) => {
      const box = document.createElement('div');
      box.className = 'trust-item';

      const icon = document.createElement('span');
      icon.className = 'trust-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = feat.icon;

      const textWrap = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = feat.title;
      const span = document.createElement('span');
      span.textContent = feat.subtitle;
      textWrap.append(strong, span);

      box.append(icon, textWrap);
      return box;
    });

    trustStripEl.replaceChildren(...items);
  } catch (error) {
    console.error('Features load error:', error);
  }
}

// ------------------------------------------------------------
// 4. Load & Render Dynamic Categories (from /api/categories)
// ------------------------------------------------------------
async function loadCategories() {
  try {
    const res = await fetch(PRODUCTS_API_URL + '/api/categories');
    if (!res.ok) return;
    allCategories = await res.json();
    renderCategoryTiles();
  } catch (error) {
    console.error('Categories load error:', error);
  }
}

function renderCategoryTiles() {
  const tiles = allCategories.map((item) => {
    const li = document.createElement('li');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'category-tile-btn';

    const imgBox = document.createElement('div');
    imgBox.className = 'category-tile-img-box';

    const img = document.createElement('img');
    img.src = item.image;
    img.alt = item.name;
    img.width = 72;
    img.height = 72;
    imgBox.appendChild(img);

    const label = document.createElement('span');
    label.className = 'category-tile-label';
    label.textContent = item.name;

    btn.append(imgBox, label);
    btn.addEventListener('click', () => {
      openCategoryView(item.name);
    });

    li.appendChild(btn);
    return li;
  });

  categoryTilesEl.replaceChildren(...tiles);
}

// ------------------------------------------------------------
// 5. Fetch Products from Backend
// ------------------------------------------------------------
async function loadAllProducts() {
  try {
    const response = await fetch(PRODUCTS_API_URL + '/api/products');
    if (!response.ok) {
      throw new Error('Failed to load products');
    }

    allProducts = await response.json();
    renderCurrentView();
  } catch (error) {
    console.error('Product load error:', error);
    shelvesContainerEl.replaceChildren();
    filteredSectionEl.hidden = true;
    catalogMessageEl.textContent =
      'Could not connect to the server. Make sure Express is running on port 3000.';
    catalogMessageEl.hidden = false;
  }
}

// Decide whether to show Home Shelves or Filtered Grid
function renderCurrentView() {
  catalogMessageEl.hidden = true;

  if (currentSearch.trim() !== '') {
    renderFilteredView('Search results for "' + currentSearch.trim() + '"', getFilteredAndSortedProducts());
    return;
  }

  if (selectedCategory !== 'All') {
    const title = selectedCategory === 'ALL_PRODUCTS' ? 'All Products' : selectedCategory;
    renderFilteredView(title, getFilteredAndSortedProducts());
    return;
  }

  filteredSectionEl.hidden = true;
  shelvesContainerEl.hidden = false;
  renderShelves();
}

function getFilteredAndSortedProducts() {
  let list = allProducts;

  if (selectedCategory !== 'All' && selectedCategory !== 'ALL_PRODUCTS') {
    list = list.filter((p) => p.category === selectedCategory);
  }

  if (currentSearch.trim() !== '') {
    const keyword = currentSearch.trim().toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(keyword) ||
        p.category.toLowerCase().includes(keyword)
    );
  }

  return sortProducts(list);
}

function sortProducts(list) {
  if (currentSort === 'price-asc') {
    return [...list].sort((a, b) => a.price - b.price);
  }
  if (currentSort === 'price-desc') {
    return [...list].sort((a, b) => b.price - a.price);
  }
  if (currentSort === 'discount') {
    return [...list].sort((a, b) => {
      const discA = a.mrp > a.price ? (a.mrp - a.price) / a.mrp : 0;
      const discB = b.mrp > b.price ? (b.mrp - b.price) / b.mrp : 0;
      return discB - discA;
    });
  }
  return list;
}

// ------------------------------------------------------------
// 6. Render Horizontal Shelves (Dynamic from Categories + Products)
// ------------------------------------------------------------
function renderShelves() {
  // Collect category names from backend categories plus any extra categories in products
  const shelfNames = allCategories.map((c) => c.name);
  for (const prod of allProducts) {
    if (!shelfNames.includes(prod.category)) {
      shelfNames.push(prod.category);
    }
  }

  const shelfSections = [];

  for (const categoryName of shelfNames) {
    const items = allProducts.filter((p) => p.category === categoryName);
    if (items.length === 0) continue;

    const section = document.createElement('section');
    section.className = 'shelf-section';

    const header = document.createElement('div');
    header.className = 'shelf-header';

    const title = document.createElement('h2');
    title.className = 'shelf-title';
    title.textContent = categoryName;

    const seeAllBtn = document.createElement('button');
    seeAllBtn.type = 'button';
    seeAllBtn.className = 'see-all-link';
    seeAllBtn.textContent = 'View all →';
    seeAllBtn.addEventListener('click', () => {
      openCategoryView(categoryName);
    });

    header.append(title, seeAllBtn);

    const trackWrapper = document.createElement('div');
    trackWrapper.className = 'shelf-track-wrapper';

    const row = document.createElement('div');
    row.className = 'shelf-row';

    for (const product of items) {
      row.appendChild(createProductCard(product));
    }

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'shelf-next-btn';
    nextBtn.textContent = '›';
    nextBtn.setAttribute('aria-label', 'Scroll ' + categoryName + ' right');
    nextBtn.addEventListener('click', () => {
      row.scrollBy({ left: 400, behavior: 'smooth' });
    });

    trackWrapper.append(row, nextBtn);
    section.append(header, trackWrapper);
    shelfSections.push(section);
  }

  shelvesContainerEl.replaceChildren(...shelfSections);
}

// ------------------------------------------------------------
// 7. Render Filtered Grid View (Category, Tab, or Search)
// ------------------------------------------------------------
function renderFilteredView(headingText, items) {
  shelvesContainerEl.hidden = true;
  filteredSectionEl.hidden = false;

  productsHeadingEl.textContent = headingText;
  productCountEl.textContent = items.length + ' items';

  if (items.length === 0) {
    productGridEl.replaceChildren();
    catalogMessageEl.textContent = 'No products found. Try another search or category!';
    catalogMessageEl.hidden = false;
    return;
  }

  const cards = items.map((product) => createProductCard(product));
  productGridEl.replaceChildren(...cards);
}

function openCategoryView(categoryName) {
  selectedCategory = categoryName;
  currentSearch = '';
  searchInputEl.value = '';
  renderCurrentView();
  catalogAreaEl.scrollIntoView({ behavior: 'smooth' });
}

// ------------------------------------------------------------
// 8. Build Single Product Card
// ------------------------------------------------------------
function createProductCard(product) {
  const card = document.createElement('article');
  card.className = 'product-card';

  if (product.mrp && product.mrp > product.price) {
    const discountPercent = Math.round(((product.mrp - product.price) / product.mrp) * 100);
    if (discountPercent > 0) {
      const badge = document.createElement('span');
      badge.className = 'discount-badge';
      badge.textContent = discountPercent + '% OFF';
      card.appendChild(badge);
    }
  }

  const topBox = document.createElement('div');

  const imgBox = document.createElement('div');
  imgBox.className = 'product-img-box';

  const img = document.createElement('img');
  img.className = 'product-img';
  img.src = product.image;
  img.alt = product.name;
  img.width = 100;
  img.height = 100;
  imgBox.appendChild(img);

  const metaRow = document.createElement('div');
  metaRow.className = 'card-meta-row';

  const rating = document.createElement('span');
  rating.className = 'rating-tag';
  const score = (4.5 + (product.id % 5) * 0.1).toFixed(1);
  rating.textContent = '★ ' + score;

  metaRow.append(rating);

  const title = document.createElement('h3');
  title.className = 'product-title';
  title.textContent = product.name;

  const unit = document.createElement('p');
  unit.className = 'product-unit';
  unit.textContent = product.unit;

  topBox.append(imgBox, metaRow, title, unit);

  const footer = document.createElement('div');
  footer.className = 'product-footer';

  const priceBox = document.createElement('div');
  priceBox.className = 'price-box';

  const price = document.createElement('span');
  price.className = 'product-price';
  price.textContent = '₹' + product.price;
  priceBox.appendChild(price);

  if (product.mrp && product.mrp > product.price) {
    const mrp = document.createElement('span');
    mrp.className = 'product-mrp';
    mrp.textContent = '₹' + product.mrp;
    priceBox.appendChild(mrp);
  }

  const actionSlot = document.createElement('div');
  actionSlot.className = 'product-action-slot';
  actionSlot.setAttribute('data-product-id', product.id);
  actionSlot.appendChild(createCardActionControl(product));

  footer.append(priceBox, actionSlot);
  card.append(topBox, footer);

  return card;
}

function createCardActionControl(product) {
  const qtyInCart = getCartQuantity(product.id);

  if (qtyInCart === 0) {
    const addButton = document.createElement('button');
    addButton.type = 'button';
    addButton.className = 'add-btn';
    addButton.textContent = '+ Add';
    addButton.addEventListener('click', () => {
      addToCart(product);
    });
    return addButton;
  }

  const stepper = document.createElement('div');
  stepper.className = 'qty-stepper';

  const minusBtn = document.createElement('button');
  minusBtn.type = 'button';
  minusBtn.className = 'qty-btn';
  minusBtn.textContent = '-';
  minusBtn.setAttribute('aria-label', 'Decrease quantity of ' + product.name);
  minusBtn.addEventListener('click', () => {
    changeCartQuantity(product.id, -1);
  });

  const countSpan = document.createElement('span');
  countSpan.className = 'qty-count';
  countSpan.textContent = qtyInCart;

  const plusBtn = document.createElement('button');
  plusBtn.type = 'button';
  plusBtn.className = 'qty-btn';
  plusBtn.textContent = '+';
  plusBtn.setAttribute('aria-label', 'Increase quantity of ' + product.name);
  plusBtn.addEventListener('click', () => {
    changeCartQuantity(product.id, 1);
  });

  stepper.append(minusBtn, countSpan, plusBtn);
  return stepper;
}

// Update only card buttons when cart changes (keeps scroll position intact)
function refreshProductCardButtons() {
  document.querySelectorAll('.product-action-slot').forEach((slot) => {
    const productId = Number(slot.getAttribute('data-product-id'));
    const product = allProducts.find((p) => p.id === productId);
    if (product) {
      slot.replaceChildren(createCardActionControl(product));
    }
  });
}

// ------------------------------------------------------------
// 9. Event Listeners
// ------------------------------------------------------------
searchFormEl.addEventListener('submit', (event) => {
  event.preventDefault();
  currentSearch = searchInputEl.value;
  renderCurrentView();
});

searchInputEl.addEventListener('input', () => {
  currentSearch = searchInputEl.value;
  renderCurrentView();
});

backToHomeBtnEl.addEventListener('click', () => {
  selectedCategory = 'All';
  currentSearch = '';
  searchInputEl.value = '';
  renderCurrentView();
});

sortSelectEl.addEventListener('change', () => {
  currentSort = sortSelectEl.value;
  renderCurrentView();
});

document.querySelectorAll('[data-category-jump]').forEach((button) => {
  button.addEventListener('click', () => {
    const targetCategory = button.getAttribute('data-category-jump');
    openCategoryView(targetCategory);
  });
});

const footerSeeAllBtn = document.getElementById('footer-see-all-btn');
if (footerSeeAllBtn) {
  footerSeeAllBtn.addEventListener('click', () => {
    openCategoryView('ALL_PRODUCTS');
  });
}

const viewAllTopBtn = document.getElementById('view-all-top-btn');
if (viewAllTopBtn) {
  viewAllTopBtn.addEventListener('click', () => {
    openCategoryView('ALL_PRODUCTS');
  });
}

document.addEventListener('cart-updated', () => {
  refreshProductCardButtons();
});

// Initialize storefront
async function initStorefront() {
  await Promise.all([loadHeroPosters(), loadFeaturesStrip(), loadCategories()]);
  await loadAllProducts();
}

initStorefront();
