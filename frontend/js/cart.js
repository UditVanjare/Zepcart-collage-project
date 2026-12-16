/* Cart, checkout, and live order tracking */

const CART_STORAGE_KEY = 'zepcart_cart';
const LAST_ORDER_KEY = 'zepcart_last_order_id';
const LAST_ORDER_TOKEN_KEY = 'zepcart_last_order_token';
const ORDER_CARD_DOCKED_KEY = 'zepcart_order_docked';

// Backend URL: uses same origin in production & on port 3000, or :3000 via Live Server / file://
const isCartDevServer =
  window.location.protocol === 'file:' ||
  ((window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port !== '' &&
    window.location.port !== '3000');

const ORDERS_API_URL = isCartDevServer
  ? window.location.hostname === '127.0.0.1'
    ? 'http://127.0.0.1:3000'
    : 'http://localhost:3000'
  : '';

// Load saved cart from localStorage, or start with an empty array
let cart = loadSavedCart();

// DOM elements
const cartBtnEl = document.getElementById('cart-btn');
const cartBtnTextEl = document.getElementById('cart-btn-text');
const cartDialogEl = document.getElementById('cart-dialog');
const closeCartBtnEl = document.getElementById('close-cart-btn');

const emptyCartBoxEl = document.getElementById('empty-cart-box');
const filledCartBoxEl = document.getElementById('filled-cart-box');
const orderSuccessBoxEl = document.getElementById('order-success-box');

const cartItemsListEl = document.getElementById('cart-items-list');
const billItemTotalEl = document.getElementById('bill-item-total');
const billDeliveryFeeEl = document.getElementById('bill-delivery-fee');
const billHandlingFeeEl = document.getElementById('bill-handling-fee');
const billGrandTotalEl = document.getElementById('bill-grand-total');

const checkoutFormEl = document.getElementById('checkout-form');
const checkoutErrorEl = document.getElementById('checkout-error');
const placeOrderBtnEl = document.getElementById('place-order-btn');
const orderSuccessMsgEl = document.getElementById('order-success-message');
const orderSuccessIdEl = document.getElementById('order-success-id');
const continueShoppingBtnEl = document.getElementById('continue-shopping-btn');

const ordersBtnEl = document.getElementById('orders-btn');
const ordersDialogEl = document.getElementById('orders-dialog');
const closeOrdersBtnEl = document.getElementById('close-orders-btn');
const ordersListEl = document.getElementById('orders-list');
const toastMessageEl = document.getElementById('toast-message');
const checkoutLoginLinkEl = document.getElementById('checkout-login-link');
const checkoutUserBadgeEl = document.getElementById('checkout-user-badge');

const liveOrderCardEl = document.getElementById('live-order-card');
const liveOrderStatusEl = document.getElementById('live-order-status');
const liveOrderSummaryEl = document.getElementById('live-order-summary');
const liveOrderEtaEl = document.getElementById('live-order-eta');
const closeLiveOrderBtnEl = document.getElementById('close-live-order-btn');
const liveOrderViewBtnEl = document.getElementById('live-order-view-btn');
const liveOrderUnhideBtnEl = document.getElementById('live-order-unhide-btn');
const liveOrderTabIconEl = document.getElementById('live-order-tab-icon');

let isOrderCardDocked = localStorage.getItem(ORDER_CARD_DOCKED_KEY) === 'true';
let toastTimerId = null;

// ------------------------------------------------------------
// 1. Cart Storage & Helper Functions
// ------------------------------------------------------------
function loadSavedCart() {
  try {
    const saved = localStorage.getItem(CART_STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (error) {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  updateCartHeaderButton();
  // Notify products.js to refresh its ADD / + / - buttons
  document.dispatchEvent(new Event('cart-updated'));
}

function getCartQuantity(productId) {
  const found = cart.find((item) => item.id === productId);
  return found ? found.quantity : 0;
}

function addToCart(product) {
  const existing = cart.find((item) => item.id === product.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({
      id: product.id,
      name: product.name,
      unit: product.unit,
      price: product.price,
      image: product.image,
      quantity: 1,
    });
  }
  saveCart();
  showToast('Added "' + product.name + '" to cart');
}

function changeCartQuantity(productId, change) {
  const index = cart.findIndex((item) => item.id === productId);
  if (index === -1) return;

  cart[index].quantity += change;

  // Remove item if quantity becomes 0 or less
  if (cart[index].quantity <= 0) {
    cart.splice(index, 1);
  }

  saveCart();
  if (cartDialogEl.open) {
    renderCartModal();
  }
}

function updateCartHeaderButton() {
  let totalItems = 0;
  let totalPrice = 0;

  for (const item of cart) {
    totalItems += item.quantity;
    totalPrice += item.price * item.quantity;
  }

  if (totalItems === 0) {
    cartBtnTextEl.textContent = 'My Cart';
  } else {
    const itemWord = totalItems === 1 ? ' item' : ' items';
    const line1 = document.createElement('span');
    line1.textContent = totalItems + itemWord;

    const line2 = document.createElement('span');
    line2.className = 'cart-btn-sub';
    line2.textContent = '₹' + totalPrice;

    cartBtnTextEl.replaceChildren(line1, line2);
  }
}

function showToast(text) {
  toastMessageEl.textContent = text;
  toastMessageEl.hidden = false;
  clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => {
    toastMessageEl.hidden = true;
  }, 2000);
}

// ------------------------------------------------------------
// 2. Render Cart & Bill Summary inside Cart <dialog>
// ------------------------------------------------------------
function renderCartModal() {
  orderSuccessBoxEl.hidden = true;
  checkoutErrorEl.hidden = true;

  if (cart.length === 0) {
    emptyCartBoxEl.hidden = false;
    filledCartBoxEl.hidden = true;
    return;
  }

  emptyCartBoxEl.hidden = true;
  filledCartBoxEl.hidden = false;

  let itemTotal = 0;

  const rowElements = cart.map((item) => {
    const lineTotal = item.price * item.quantity;
    itemTotal += lineTotal;

    const li = document.createElement('li');
    li.className = 'cart-item-row';

    const infoDiv = document.createElement('div');
    infoDiv.className = 'cart-item-info';

    const img = document.createElement('img');
    img.className = 'cart-item-img';
    img.src = item.image;
    img.alt = item.name;
    img.width = 44;
    img.height = 44;

    const textDiv = document.createElement('div');
    const nameEl = document.createElement('p');
    nameEl.className = 'cart-item-name';
    nameEl.textContent = item.name;

    const metaEl = document.createElement('p');
    metaEl.className = 'cart-item-meta';
    metaEl.textContent = item.unit + ' • ₹' + item.price;

    textDiv.append(nameEl, metaEl);
    infoDiv.append(img, textDiv);

    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'cart-item-actions';

    const stepper = document.createElement('div');
    stepper.className = 'qty-stepper';

    const minusBtn = document.createElement('button');
    minusBtn.type = 'button';
    minusBtn.className = 'qty-btn';
    minusBtn.textContent = '-';
    minusBtn.setAttribute('aria-label', 'Decrease quantity of ' + item.name);
    minusBtn.addEventListener('click', () => changeCartQuantity(item.id, -1));

    const qtySpan = document.createElement('span');
    qtySpan.className = 'qty-count';
    qtySpan.textContent = item.quantity;

    const plusBtn = document.createElement('button');
    plusBtn.type = 'button';
    plusBtn.className = 'qty-btn';
    plusBtn.textContent = '+';
    plusBtn.setAttribute('aria-label', 'Increase quantity of ' + item.name);
    plusBtn.addEventListener('click', () => changeCartQuantity(item.id, 1));

    stepper.append(minusBtn, qtySpan, plusBtn);

    const lineTotalEl = document.createElement('span');
    lineTotalEl.className = 'cart-line-total';
    lineTotalEl.textContent = '₹' + lineTotal;

    actionsDiv.append(stepper, lineTotalEl);
    li.append(infoDiv, actionsDiv);
    return li;
  });

  cartItemsListEl.replaceChildren(...rowElements);

  const deliveryFee = itemTotal >= 199 ? 0 : 25;
  const handlingFee = 5;
  const grandTotal = itemTotal + deliveryFee + handlingFee;

  billItemTotalEl.textContent = '₹' + itemTotal;
  billDeliveryFeeEl.textContent = deliveryFee === 0 ? 'FREE' : '₹' + deliveryFee;
  billHandlingFeeEl.textContent = '₹' + handlingFee;
  billGrandTotalEl.textContent = '₹' + grandTotal;

  fillCheckoutFromAccount();
}

function fillCheckoutFromAccount() {
  const user = typeof getLoggedInUser === 'function' ? getLoggedInUser() : null;
  const nameInput = document.getElementById('customer-name');
  const phoneInput = document.getElementById('customer-phone');
  const addressInput = document.getElementById('customer-address');

  if (user) {
    checkoutLoginLinkEl.hidden = true;
    checkoutUserBadgeEl.textContent = 'Signed in (' + user.phone + ') — delivery details auto-filled';
    checkoutUserBadgeEl.hidden = false;

    nameInput.value = user.fullName;
    phoneInput.value = user.phone;
    addressInput.value = user.address;
  } else {
    checkoutLoginLinkEl.hidden = false;
    checkoutUserBadgeEl.hidden = true;
  }
}

// ------------------------------------------------------------
// 3. Place Order (POST /api/orders)
// ------------------------------------------------------------
checkoutFormEl.addEventListener('submit', async (event) => {
  event.preventDefault();
  checkoutErrorEl.hidden = true;

  const customerName = document.getElementById('customer-name').value.trim();
  const phone = document.getElementById('customer-phone').value.trim();
  const address = document.getElementById('customer-address').value.trim();
  const paymentMethod = document.getElementById('payment-method').value;

  if (!customerName || !phone || !address) {
    checkoutErrorEl.textContent = 'Please fill in all delivery details.';
    checkoutErrorEl.hidden = false;
    return;
  }

  placeOrderBtnEl.disabled = true;
  placeOrderBtnEl.textContent = 'Placing Order...';

  try {
    const activeUser = typeof getLoggedInUser === 'function' ? getLoggedInUser() : null;

    const orderPayload = {
      userId: activeUser ? activeUser.userId : phone,
      customerName: customerName,
      phone: phone,
      address: address,
      paymentMethod: paymentMethod,
      items: cart.map((item) => ({
        id: item.id,
        quantity: item.quantity,
      })),
    };

    const authToken = typeof getAuthToken === 'function' ? getAuthToken() : '';
    const orderHeaders = { 'Content-Type': 'application/json' };
    if (authToken) {
      orderHeaders.Authorization = 'Bearer ' + authToken;
    }

    const response = await fetch(ORDERS_API_URL + '/api/orders', {
      method: 'POST',
      headers: orderHeaders,
      body: JSON.stringify(orderPayload),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Could not place order');
    }

    // Clear cart, save last order ID & token for live tracking, and show expanded card
    localStorage.setItem(LAST_ORDER_KEY, data.order.orderId);
    if (data.orderToken) {
      localStorage.setItem(LAST_ORDER_TOKEN_KEY, data.orderToken);
    }
    isOrderCardDocked = false;
    localStorage.setItem(ORDER_CARD_DOCKED_KEY, 'false');
    cart = [];
    saveCart();
    checkoutFormEl.reset();

    filledCartBoxEl.hidden = true;
    emptyCartBoxEl.hidden = true;
    orderSuccessBoxEl.hidden = false;
    orderSuccessMsgEl.textContent =
      'Thanks ' +
      data.order.customerName +
      '! Total ₹' +
      data.order.grandTotal +
      ' (' +
      data.order.paymentMethod +
      '). Delivering soon.';
    orderSuccessIdEl.textContent = 'Order ID: #' + data.order.orderId;
    refreshLiveOrderCard();
  } catch (error) {
    checkoutErrorEl.textContent = '⚠️ ' + error.message;
    checkoutErrorEl.hidden = false;
    checkoutErrorEl.scrollIntoView({ block: 'nearest' });
  } finally {
    placeOrderBtnEl.disabled = false;
    placeOrderBtnEl.textContent = 'Place Order';
  }
});

// ------------------------------------------------------------
// 4. Past Orders Modal (GET /api/orders)
// ------------------------------------------------------------
async function openPastOrders() {
  ordersListEl.replaceChildren();
  const loadingMsg = document.createElement('p');
  loadingMsg.className = 'empty-subtitle';
  loadingMsg.textContent = 'Loading past orders...';
  ordersListEl.appendChild(loadingMsg);

  ordersDialogEl.showModal();

  try {
    const activeUser = typeof getLoggedInUser === 'function' ? getLoggedInUser() : null;
    const authToken = typeof getAuthToken === 'function' ? getAuthToken() : '';
    const lastOrderId = localStorage.getItem(LAST_ORDER_KEY);
    const lastOrderToken = localStorage.getItem(LAST_ORDER_TOKEN_KEY);

    const canQueryUser = Boolean(activeUser && authToken);
    const canQueryGuestOrder = Boolean(lastOrderId && lastOrderToken);

    if (!canQueryUser && !canQueryGuestOrder) {
      const box = document.createElement('div');
      box.className = 'empty-state';

      const msg = document.createElement('p');
      msg.className = 'empty-subtitle';
      msg.textContent = 'Please log in with your phone number to view your past orders.';

      const loginBtn = document.createElement('button');
      loginBtn.type = 'button';
      loginBtn.className = 'place-order-btn';
      loginBtn.textContent = 'Login / Sign Up';
      loginBtn.addEventListener('click', () => {
        ordersDialogEl.close();
        if (typeof openAuthDialog === 'function') {
          openAuthDialog('login');
        }
      });

      box.append(msg, loginBtn);
      ordersListEl.replaceChildren(box);
      return;
    }

    const ordersUrl = canQueryUser
      ? ORDERS_API_URL + '/api/orders?userId=' + encodeURIComponent(activeUser.userId)
      : ORDERS_API_URL + '/api/orders?orderId=' + encodeURIComponent(lastOrderId);
    const requestToken = canQueryUser ? authToken : lastOrderToken;
    const response = await fetch(ordersUrl, {
      headers: { Authorization: 'Bearer ' + requestToken },
    });
    if (!response.ok) {
      throw new Error('Could not load orders');
    }

    const orders = await response.json();

    if (orders.length === 0) {
      const emptyMsg = document.createElement('p');
      emptyMsg.className = 'empty-state';
      emptyMsg.textContent = 'No orders placed yet. Add items to cart and place your first order!';
      ordersListEl.replaceChildren(emptyMsg);
      return;
    }

    const cards = orders.map((order) => {
      const card = document.createElement('article');
      card.className = 'order-card';

      const topRow = document.createElement('div');
      topRow.className = 'order-card-top';

      const idEl = document.createElement('strong');
      idEl.textContent = 'Order #' + order.orderId;

      const statusEl = document.createElement('span');
      statusEl.className = 'order-status-pill';
      statusEl.textContent = order.status;

      topRow.append(idEl, statusEl);

      const metaEl = document.createElement('p');
      metaEl.className = 'order-meta';
      metaEl.textContent = order.customerName + ' • ' + order.createdAt;

      const summaryText = order.items
        .map((item) => item.name + ' x ' + item.quantity)
        .join(', ');

      const itemsEl = document.createElement('p');
      itemsEl.className = 'order-items-summary';
      itemsEl.textContent = summaryText;

      const totalEl = document.createElement('p');
      totalEl.className = 'order-total-line';
      totalEl.textContent = 'Paid: ₹' + order.grandTotal + ' (' + order.paymentMethod + ')';

      card.append(topRow, metaEl, itemsEl, totalEl);
      return card;
    });

    ordersListEl.replaceChildren(...cards);
  } catch (error) {
    const errMsg = document.createElement('p');
    errMsg.className = 'form-error';
    errMsg.textContent = 'Failed to load orders from server.';
    ordersListEl.replaceChildren(errMsg);
  }
}

// ------------------------------------------------------------
// 5. Modal Open / Close & Click-Outside Helpers
// ------------------------------------------------------------
function enableBackdropClose(dialogEl) {
  dialogEl.addEventListener('click', (event) => {
    const rect = dialogEl.getBoundingClientRect();
    const clickedOutside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;

    if (clickedOutside) {
      dialogEl.close();
    }
  });
}

cartBtnEl.addEventListener('click', () => {
  renderCartModal();
  cartDialogEl.showModal();
});

closeCartBtnEl.addEventListener('click', () => {
  cartDialogEl.close();
});

continueShoppingBtnEl.addEventListener('click', () => {
  cartDialogEl.close();
});

ordersBtnEl.addEventListener('click', openPastOrders);

closeOrdersBtnEl.addEventListener('click', () => {
  ordersDialogEl.close();
});

enableBackdropClose(cartDialogEl);
enableBackdropClose(ordersDialogEl);

if (checkoutLoginLinkEl) {
  checkoutLoginLinkEl.addEventListener('click', () => {
    if (typeof openAuthDialog === 'function') {
      openAuthDialog('login');
    }
  });
}

document.addEventListener('auth-updated', () => {
  if (cartDialogEl.open) {
    fillCheckoutFromAccount();
  }
  refreshLiveOrderCard();
});

// ------------------------------------------------------------
// 6. Bottom-Right Live Order Status Card
// ------------------------------------------------------------
function applyOrderCardDockState(docked) {
  isOrderCardDocked = docked;
  localStorage.setItem(ORDER_CARD_DOCKED_KEY, docked ? 'true' : 'false');
  liveOrderCardEl.classList.toggle('is-docked', docked);
  if (liveOrderUnhideBtnEl) {
    liveOrderUnhideBtnEl.hidden = !docked;
  }
}

function hideOrderTrackerCompletely() {
  liveOrderCardEl.hidden = true;
  if (liveOrderUnhideBtnEl) {
    liveOrderUnhideBtnEl.hidden = true;
  }
}

async function refreshLiveOrderCard() {
  if (!liveOrderCardEl) return;

  const activeUser = typeof getLoggedInUser === 'function' ? getLoggedInUser() : null;
  const authToken = typeof getAuthToken === 'function' ? getAuthToken() : '';
  const lastOrderId = localStorage.getItem(LAST_ORDER_KEY);
  const lastOrderToken = localStorage.getItem(LAST_ORDER_TOKEN_KEY);

  let url = '';
  let requestToken = '';
  if (activeUser && activeUser.userId && authToken) {
    url = ORDERS_API_URL + '/api/orders?userId=' + encodeURIComponent(activeUser.userId);
    requestToken = authToken;
  } else if (lastOrderId && lastOrderToken) {
    url = ORDERS_API_URL + '/api/orders?orderId=' + encodeURIComponent(lastOrderId);
    requestToken = lastOrderToken;
  } else {
    hideOrderTrackerCompletely();
    return;
  }

  try {
    const res = await fetch(url, {
      headers: { Authorization: 'Bearer ' + requestToken },
    });
    if (!res.ok) {
      hideOrderTrackerCompletely();
      return;
    }

    const orders = await res.json();
    // Show card only if an order is currently Packing or Out for Delivery
    const activeOrder = orders.find((order) => {
      const st = String(order.status || '').toLowerCase();
      return st.includes('packing') || st.includes('out for delivery');
    });

    if (!activeOrder) {
      hideOrderTrackerCompletely();
      return;
    }

    const isOut = String(activeOrder.status).toLowerCase().includes('out for delivery');
    liveOrderCardEl.classList.toggle('is-out-for-delivery', isOut);
    if (liveOrderUnhideBtnEl) {
      liveOrderUnhideBtnEl.classList.toggle('is-out-for-delivery', isOut);
    }

    if (isOut) {
      liveOrderStatusEl.textContent = '🛵 Out for Delivery';
      liveOrderEtaEl.textContent = 'On the way now';
      if (liveOrderTabIconEl) liveOrderTabIconEl.textContent = '🛵';
    } else {
      liveOrderStatusEl.textContent = '📦 Packing your order';
      liveOrderEtaEl.textContent = 'Delivering soon';
      if (liveOrderTabIconEl) liveOrderTabIconEl.textContent = '📦';
    }

    const totalQty = activeOrder.items.reduce((sum, item) => sum + item.quantity, 0);
    const itemWord = totalQty === 1 ? 'item' : 'items';
    liveOrderSummaryEl.textContent =
      'Order #' + activeOrder.orderId + ' • ' + totalQty + ' ' + itemWord + ' • ₹' + activeOrder.grandTotal;

    liveOrderCardEl.hidden = false;
    applyOrderCardDockState(isOrderCardDocked);
  } catch (err) {
    hideOrderTrackerCompletely();
  }
}

if (closeLiveOrderBtnEl) {
  closeLiveOrderBtnEl.addEventListener('click', () => {
    applyOrderCardDockState(true);
  });
}

if (liveOrderUnhideBtnEl) {
  liveOrderUnhideBtnEl.addEventListener('click', () => {
    applyOrderCardDockState(false);
  });
}

if (liveOrderViewBtnEl) {
  liveOrderViewBtnEl.addEventListener('click', openPastOrders);
}

// Initialize header button count & live order card on page load
updateCartHeaderButton();
refreshLiveOrderCard();

// Gently refresh live order status every 10s so status updates from Admin appear
setInterval(() => {
  if (document.visibilityState === 'visible') {
    refreshLiveOrderCard();
  }
}, 10000);
