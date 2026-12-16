/* Store admin dashboard */

// Same origin in production & port 3000; fall back to :3000 only via Live Server / file://
const isAdminDevServer =
  window.location.protocol === 'file:' ||
  ((window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port !== '' &&
    window.location.port !== '3000');

const ADMIN_API_URL = isAdminDevServer
  ? window.location.hostname === '127.0.0.1'
    ? 'http://127.0.0.1:3000'
    : 'http://localhost:3000'
  : '';

const ADMIN_TOKEN_KEY = 'zepcart_admin_token';

let adminToken = sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';

const adminLoginViewEl = document.getElementById('admin-login-view');
const adminDashboardViewEl = document.getElementById('admin-dashboard-view');
const adminLoginFormEl = document.getElementById('admin-login-form');
const adminLoginErrorEl = document.getElementById('admin-login-error');
const adminEmailBadgeEl = document.getElementById('admin-email-badge');
const adminLogoutBtnEl = document.getElementById('admin-logout-btn');
const statusMsgEl = document.getElementById('admin-status-msg');

function showAdminMessage(text, isError) {
  statusMsgEl.textContent = (isError ? '⚠️ ' : '') + text;
  statusMsgEl.classList.toggle('is-error', Boolean(isError));
  statusMsgEl.hidden = false;
  setTimeout(() => {
    statusMsgEl.hidden = true;
  }, 3500);
}

// Helper for authenticated Admin API calls
async function adminFetch(endpoint, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (adminToken) {
    headers.Authorization = 'Bearer ' + adminToken;
  }

  const res = await fetch(ADMIN_API_URL + endpoint, { ...options, headers });

  if (res.status === 401) {
    setAdminLoggedOut('Session expired. Please log in again.');
    throw new Error('Unauthorized');
  }

  return res;
}

function setAdminLoggedIn(admin) {
  adminLoginViewEl.hidden = true;
  adminDashboardViewEl.hidden = false;
  adminEmailBadgeEl.textContent = 'Admin: ' + admin.phone;
  adminEmailBadgeEl.hidden = false;
  adminLogoutBtnEl.hidden = false;
  loadDashboard();
}

function setAdminLoggedOut(errorMsg) {
  adminToken = '';
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  adminDashboardViewEl.hidden = true;
  adminLoginViewEl.hidden = false;
  adminEmailBadgeEl.hidden = true;
  adminLogoutBtnEl.hidden = true;

  if (errorMsg) {
    adminLoginErrorEl.textContent = errorMsg;
    adminLoginErrorEl.hidden = false;
  }
}

// Check existing session on page load
async function checkAdminSession() {
  if (!adminToken) {
    setAdminLoggedOut();
    return;
  }

  try {
    const res = await fetch(ADMIN_API_URL + '/api/admin/me', {
      headers: { Authorization: 'Bearer ' + adminToken },
    });

    if (!res.ok) {
      setAdminLoggedOut();
      return;
    }

    const data = await res.json();
    setAdminLoggedIn(data.admin);
  } catch (err) {
    setAdminLoggedOut();
  }
}

// Admin Login Form Submit
adminLoginFormEl.addEventListener('submit', async (e) => {
  e.preventDefault();
  adminLoginErrorEl.hidden = true;

  const phone = document.getElementById('admin-phone').value.trim();
  const password = document.getElementById('admin-password').value;

  try {
    const res = await fetch(ADMIN_API_URL + '/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phone, password: password }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Invalid admin phone number or password.');
    }

    adminToken = data.token;
    sessionStorage.setItem(ADMIN_TOKEN_KEY, adminToken);
    adminLoginFormEl.reset();
    setAdminLoggedIn(data.admin);
  } catch (error) {
    adminLoginErrorEl.textContent = '⚠️ ' + error.message;
    adminLoginErrorEl.hidden = false;
  }
});

// Admin Logout
adminLogoutBtnEl.addEventListener('click', async () => {
  try {
    await fetch(ADMIN_API_URL + '/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + adminToken },
    });
  } catch (err) {
    // Ignore network error on logout
  }
  setAdminLoggedOut();
});

// ------------------------------------------------------------
// 1. Tab Switching
// ------------------------------------------------------------
document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetId = btn.getAttribute('data-panel');

    document.querySelectorAll('.admin-tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');

    document.querySelectorAll('.admin-panel').forEach((panel) => {
      panel.hidden = panel.id !== targetId;
    });
  });
});

// ------------------------------------------------------------
// 2. Load All Data for Admin Dashboard
// ------------------------------------------------------------
async function loadDashboard() {
  await Promise.all([
    loadCategoriesAdmin(),
    loadProductsAdmin(),
    loadPostersAdmin(),
    loadFeaturesAdmin(),
    loadOrdersAdmin(),
  ]);
}

// ------------------------------------------------------------
// 3. Categories Management
// ------------------------------------------------------------
async function loadCategoriesAdmin() {
  const res = await adminFetch('/api/categories');
  const categories = await res.json();

  document.getElementById('stat-categories').textContent = categories.length;

  const prodCatSelect = document.getElementById('prod-category');
  const posterCatSelect = document.getElementById('poster-category');

  const prodOptions = categories.map((cat) => {
    const opt = document.createElement('option');
    opt.value = cat.name;
    opt.textContent = cat.name;
    return opt;
  });
  prodCatSelect.replaceChildren(...prodOptions);

  const posterOptions = [
    (() => {
      const opt = document.createElement('option');
      opt.value = 'All';
      opt.textContent = 'All Categories (Home)';
      return opt;
    })(),
    ...categories.map((cat) => {
      const opt = document.createElement('option');
      opt.value = cat.name;
      opt.textContent = cat.name;
      return opt;
    }),
  ];
  posterCatSelect.replaceChildren(...posterOptions);

  const listEl = document.getElementById('admin-categories-list');
  const rows = categories.map((cat) => {
    const row = document.createElement('div');
    row.className = 'admin-row';

    const left = document.createElement('div');
    left.className = 'admin-row-left';

    const img = document.createElement('img');
    img.className = 'admin-thumb';
    img.src = cat.image;
    img.alt = cat.name;

    const info = document.createElement('div');
    const title = document.createElement('p');
    title.className = 'admin-row-title';
    title.textContent = cat.name;
    const sub = document.createElement('p');
    sub.className = 'admin-row-sub';
    sub.textContent = 'ID #' + cat.id;
    info.append(title, sub);

    left.append(img, info);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'delete-btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async () => {
      await adminFetch('/api/categories/' + cat.id, { method: 'DELETE' });
      showAdminMessage('Category removed.');
      loadCategoriesAdmin();
    });

    row.append(left, delBtn);
    return row;
  });

  listEl.replaceChildren(...rows);
}

document.getElementById('add-category-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('cat-name').value.trim();
  const customImg = document.getElementById('cat-image-custom').value.trim();
  const selectedImg = document.getElementById('cat-image-select').value;

  const res = await adminFetch('/api/categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: name,
      image: customImg || selectedImg,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    showAdminMessage(data.message || 'Action failed. Please check the fields.', true);
    return;
  }

  e.target.reset();
  showAdminMessage('Category "' + data.category.name + '" added!');
  loadCategoriesAdmin();
});

// ------------------------------------------------------------
// 4. Products Management
// ------------------------------------------------------------
async function loadProductsAdmin() {
  const res = await adminFetch('/api/products');
  const products = await res.json();

  document.getElementById('stat-products').textContent = products.length;

  const listEl = document.getElementById('admin-products-list');
  const rows = [...products].reverse().map((prod) => {
    const row = document.createElement('div');
    row.className = 'admin-row';

    const left = document.createElement('div');
    left.className = 'admin-row-left';

    const img = document.createElement('img');
    img.className = 'admin-thumb';
    img.src = prod.image;
    img.alt = prod.name;

    const info = document.createElement('div');
    const title = document.createElement('p');
    title.className = 'admin-row-title';
    title.textContent = prod.name;
    const sub = document.createElement('p');
    sub.className = 'admin-row-sub';
    sub.textContent = prod.category + ' • ' + prod.unit + ' • ₹' + prod.price;
    info.append(title, sub);

    left.append(img, info);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'delete-btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async () => {
      await adminFetch('/api/products/' + prod.id, { method: 'DELETE' });
      showAdminMessage('Product removed.');
      loadProductsAdmin();
    });

    row.append(left, delBtn);
    return row;
  });

  listEl.replaceChildren(...rows);
}

document.getElementById('add-product-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const customImg = document.getElementById('prod-image-custom').value.trim();
  const selectedImg = document.getElementById('prod-image-select').value;

  const payload = {
    name: document.getElementById('prod-name').value.trim(),
    category: document.getElementById('prod-category').value,
    unit: document.getElementById('prod-unit').value.trim(),
    price: document.getElementById('prod-price').value,
    mrp: document.getElementById('prod-mrp').value,
    image: customImg || selectedImg,
  };

  const res = await adminFetch('/api/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    showAdminMessage(data.message || 'Action failed. Please check the fields.', true);
    return;
  }

  e.target.reset();
  showAdminMessage('Product "' + data.product.name + '" added!');
  loadProductsAdmin();
});

// ------------------------------------------------------------
// 5. Hero Posters Management
// ------------------------------------------------------------
async function loadPostersAdmin() {
  const res = await adminFetch('/api/posters');
  const posters = await res.json();

  document.getElementById('stat-posters').textContent = posters.length;

  const listEl = document.getElementById('admin-posters-list');
  const rows = posters.map((poster) => {
    const row = document.createElement('div');
    row.className = 'admin-row';

    const left = document.createElement('div');
    left.className = 'admin-row-left';

    const img = document.createElement('img');
    img.className = 'admin-poster-thumb';
    img.src = poster.image;
    img.alt = poster.title;

    const info = document.createElement('div');
    const title = document.createElement('p');
    title.className = 'admin-row-title';
    title.textContent = poster.title;
    const sub = document.createElement('p');
    sub.className = 'admin-row-sub';
    sub.textContent = poster.badge + ' • Opens: ' + poster.targetCategory;
    info.append(title, sub);

    left.append(img, info);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'delete-btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async () => {
      await adminFetch('/api/posters/' + poster.id, { method: 'DELETE' });
      showAdminMessage('Hero poster removed.');
      loadPostersAdmin();
    });

    row.append(left, delBtn);
    return row;
  });

  listEl.replaceChildren(...rows);
}

document.getElementById('add-poster-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const customImg = document.getElementById('poster-image-custom').value.trim();
  const selectedImg = document.getElementById('poster-image-select').value;

  const payload = {
    badge: document.getElementById('poster-badge').value.trim(),
    title: document.getElementById('poster-title').value.trim(),
    subtitle: document.getElementById('poster-subtitle').value.trim(),
    ctaText: document.getElementById('poster-cta').value.trim(),
    targetCategory: document.getElementById('poster-category').value,
    image: customImg || selectedImg,
    theme: document.getElementById('poster-theme').value,
  };

  const res = await adminFetch('/api/posters', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    showAdminMessage(data.message || 'Action failed. Please check the fields.', true);
    return;
  }

  e.target.reset();
  showAdminMessage('Hero poster added!');
  loadPostersAdmin();
});

// ------------------------------------------------------------
// 6. Store Features Management
// ------------------------------------------------------------
async function loadFeaturesAdmin() {
  const res = await adminFetch('/api/features');
  const features = await res.json();

  const listEl = document.getElementById('admin-features-list');
  const rows = features.map((feat) => {
    const row = document.createElement('div');
    row.className = 'admin-row';

    const left = document.createElement('div');
    left.className = 'admin-row-left';

    const icon = document.createElement('span');
    icon.className = 'trust-icon';
    icon.textContent = feat.icon;

    const info = document.createElement('div');
    const title = document.createElement('p');
    title.className = 'admin-row-title';
    title.textContent = feat.title;
    const sub = document.createElement('p');
    sub.className = 'admin-row-sub';
    sub.textContent = feat.subtitle;
    info.append(title, sub);

    left.append(icon, info);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'delete-btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async () => {
      await adminFetch('/api/features/' + feat.id, { method: 'DELETE' });
      showAdminMessage('Feature removed.');
      loadFeaturesAdmin();
    });

    row.append(left, delBtn);
    return row;
  });

  listEl.replaceChildren(...rows);
}

document.getElementById('add-feature-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    icon: document.getElementById('feat-icon').value.trim(),
    title: document.getElementById('feat-title').value.trim(),
    subtitle: document.getElementById('feat-subtitle').value.trim(),
  };

  const res = await adminFetch('/api/features', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    showAdminMessage(data.message || 'Action failed. Please check the fields.', true);
    return;
  }

  e.target.reset();
  showAdminMessage('Store feature added!');
  loadFeaturesAdmin();
});

// ------------------------------------------------------------
// 7. Customer Orders Management
// ------------------------------------------------------------
async function loadOrdersAdmin() {
  const res = await adminFetch('/api/orders');
  const orders = await res.json();

  document.getElementById('stat-orders').textContent = orders.length;

  const listEl = document.getElementById('admin-orders-list');
  if (orders.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'admin-row-sub';
    empty.textContent = 'No customer orders placed yet.';
    listEl.replaceChildren(empty);
    return;
  }

  const rows = orders.map((order) => {
    const row = document.createElement('div');
    row.className = 'admin-row';

    const left = document.createElement('div');
    left.className = 'admin-row-left';

    const info = document.createElement('div');
    const title = document.createElement('p');
    title.className = 'admin-row-title';
    title.textContent = 'Order #' + order.orderId + ' — ' + order.customerName + ' (₹' + order.grandTotal + ')';
    const sub = document.createElement('p');
    sub.className = 'admin-row-sub';
    sub.textContent = order.address + ' • ' + order.items.map((i) => i.name + ' x' + i.quantity).join(', ');
    info.append(title, sub);
    left.appendChild(info);

    const statusSelect = document.createElement('select');
    statusSelect.className = 'order-status-select';
    ['Confirmed - Packing now', 'Out for Delivery', 'Delivered'].forEach((statusText) => {
      const opt = document.createElement('option');
      opt.value = statusText;
      opt.textContent = statusText;
      if (order.status === statusText) opt.selected = true;
      statusSelect.appendChild(opt);
    });

    statusSelect.addEventListener('change', async () => {
      await adminFetch('/api/orders/' + order.orderId, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: statusSelect.value }),
      });
      showAdminMessage('Updated Order #' + order.orderId + ' status!');
    });

    row.append(left, statusSelect);
    return row;
  });

  listEl.replaceChildren(...rows);
}

// Check if admin is already signed in
checkAdminSession();
