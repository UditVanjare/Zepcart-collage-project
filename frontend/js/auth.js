/* Authentication and saved delivery details */

const USER_STORAGE_KEY = 'zepcart_user';
const USER_TOKEN_KEY = 'zepcart_user_token';
const ADMIN_SESSION_KEY = 'zepcart_admin_token';

// Same origin in production & port 3000; fall back to :3000 only via Live Server / file://
const isAuthDevServer =
  window.location.protocol === 'file:' ||
  ((window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port !== '' &&
    window.location.port !== '3000');

const AUTH_API_URL = isAuthDevServer
  ? window.location.hostname === '127.0.0.1'
    ? 'http://127.0.0.1:3000'
    : 'http://localhost:3000'
  : '';

let currentUser = loadSavedUser();

// DOM Elements
const authBtnEl = document.getElementById('auth-btn');
const authBtnTextEl = document.getElementById('auth-btn-text');
const authDialogEl = document.getElementById('auth-dialog');
const authDialogTitleEl = document.getElementById('auth-dialog-title');
const closeAuthBtnEl = document.getElementById('close-auth-btn');

const authFormsBoxEl = document.getElementById('auth-forms-box');
const profileBoxEl = document.getElementById('profile-box');

const tabLoginBtnEl = document.getElementById('tab-login-btn');
const tabSignupBtnEl = document.getElementById('tab-signup-btn');
const loginFormEl = document.getElementById('login-form');
const signupFormEl = document.getElementById('signup-form');
const loginErrorEl = document.getElementById('login-error');
const signupErrorEl = document.getElementById('signup-error');

const profileUserIdTagEl = document.getElementById('profile-userid-tag');
const profileFormEl = document.getElementById('profile-form');
const profileNameEl = document.getElementById('profile-name');
const profilePhoneEl = document.getElementById('profile-phone');
const profileAddressEl = document.getElementById('profile-address');
const profileStatusEl = document.getElementById('profile-status');
const profileErrorEl = document.getElementById('profile-error');
const logoutBtnEl = document.getElementById('logout-btn');
const adminNavLinkEl = document.getElementById('admin-nav-link');

// ------------------------------------------------------------
// 1. Session Helpers (used by cart.js too)
// ------------------------------------------------------------
function loadSavedUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function setLoggedInUser(user, token) {
  currentUser = user;
  if (user) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    if (token) {
      localStorage.setItem(USER_TOKEN_KEY, token);
    }
  } else {
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem(USER_TOKEN_KEY);
  }
  updateAuthNavbarButton();
  document.dispatchEvent(new Event('auth-updated'));
}

function getAuthToken() {
  return localStorage.getItem(USER_TOKEN_KEY) || sessionStorage.getItem(ADMIN_SESSION_KEY) || '';
}

function getLoggedInUser() {
  return currentUser;
}

function updateAuthNavbarButton() {
  const hasAdminToken = Boolean(sessionStorage.getItem(ADMIN_SESSION_KEY));
  if (adminNavLinkEl) {
    adminNavLinkEl.hidden = !hasAdminToken;
  }

  if (currentUser) {
    const firstName = currentUser.fullName.split(' ')[0];
    authBtnTextEl.textContent = '👤 ' + firstName + ' ▾';
  } else {
    authBtnTextEl.textContent = 'Login / Sign Up';
  }
}

function switchAuthTab(tabName) {
  loginErrorEl.hidden = true;
  signupErrorEl.hidden = true;

  if (tabName === 'signup') {
    tabLoginBtnEl.classList.remove('active');
    tabSignupBtnEl.classList.add('active');
    loginFormEl.hidden = true;
    signupFormEl.hidden = false;
  } else {
    tabSignupBtnEl.classList.remove('active');
    tabLoginBtnEl.classList.add('active');
    signupFormEl.hidden = true;
    loginFormEl.hidden = false;
  }
}

function openAuthDialog(defaultTab) {
  profileStatusEl.hidden = true;
  profileErrorEl.hidden = true;

  if (currentUser) {
    authDialogTitleEl.textContent = 'My Account';
    authFormsBoxEl.hidden = true;
    profileBoxEl.hidden = false;
    profileUserIdTagEl.textContent = 'Phone: ' + currentUser.phone;
    profileNameEl.value = currentUser.fullName;
    profilePhoneEl.value = currentUser.phone;
    profileAddressEl.value = currentUser.address;
  } else {
    authDialogTitleEl.textContent = 'Login or Sign Up';
    profileBoxEl.hidden = true;
    authFormsBoxEl.hidden = false;
    switchAuthTab(defaultTab || 'login');
  }

  authDialogEl.showModal();
}

// ------------------------------------------------------------
// 2. Login Submit (POST /api/auth/login)
// ------------------------------------------------------------
loginFormEl.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginErrorEl.hidden = true;

  const phone = document.getElementById('login-phone').value.trim();
  const password = document.getElementById('login-password').value;

  try {
    const res = await fetch(AUTH_API_URL + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phone, password: password }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Invalid phone number or password.');
    }

    if (data.isAdmin && data.token) {
      localStorage.removeItem(USER_TOKEN_KEY);
      sessionStorage.setItem(ADMIN_SESSION_KEY, data.token);
      setLoggedInUser(data.user);
    } else {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      setLoggedInUser(data.user, data.token);
    }

    loginFormEl.reset();
    authDialogEl.close();
    if (typeof showToast === 'function') {
      showToast('Welcome back, ' + data.user.fullName + '!');
    }
  } catch (error) {
    loginErrorEl.textContent = '⚠️ ' + (error.message || 'Login failed. Please try again.');
    loginErrorEl.hidden = false;
    loginErrorEl.scrollIntoView({ block: 'nearest' });
  }
});

// ------------------------------------------------------------
// 3. Sign Up Submit (POST /api/auth/signup)
// ------------------------------------------------------------
signupFormEl.addEventListener('submit', async (event) => {
  event.preventDefault();
  signupErrorEl.hidden = true;

  const payload = {
    fullName: document.getElementById('signup-name').value.trim(),
    phone: document.getElementById('signup-phone').value.trim(),
    address: document.getElementById('signup-address').value.trim(),
    password: document.getElementById('signup-password').value,
  };

  try {
    const res = await fetch(AUTH_API_URL + '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Sign up failed. Please check your details.');
    }

    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    setLoggedInUser(data.user, data.token);
    signupFormEl.reset();
    authDialogEl.close();
    if (typeof showToast === 'function') {
      showToast('Account created! Welcome, ' + data.user.fullName);
    }
  } catch (error) {
    signupErrorEl.textContent = '⚠️ ' + (error.message || 'Could not create account.');
    signupErrorEl.hidden = false;
    signupErrorEl.scrollIntoView({ block: 'nearest' });
  }
});

// ------------------------------------------------------------
// 4. Update Saved Delivery Details (PUT /api/auth/user/:userId)
// ------------------------------------------------------------
profileFormEl.addEventListener('submit', async (event) => {
  event.preventDefault();
  profileStatusEl.hidden = true;
  profileErrorEl.hidden = true;

  if (!currentUser) return;

  try {
    const token = getAuthToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = 'Bearer ' + token;
    }

    const res = await fetch(AUTH_API_URL + '/api/auth/user/' + currentUser.userId, {
      method: 'PUT',
      headers: headers,
      body: JSON.stringify({
        fullName: profileNameEl.value.trim(),
        address: profileAddressEl.value.trim(),
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.status === 401 || res.status === 403) {
      setLoggedInUser(null);
      throw new Error('Session expired. Please log in again.');
    }
    if (!res.ok) {
      throw new Error(data.message || 'Could not update delivery details');
    }

    setLoggedInUser(data.user);
    profileStatusEl.textContent = 'Delivery details saved!';
    profileStatusEl.hidden = false;
  } catch (error) {
    profileErrorEl.textContent = '⚠️ ' + error.message;
    profileErrorEl.hidden = false;
  }
});

logoutBtnEl.addEventListener('click', () => {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
  setLoggedInUser(null);
  authDialogEl.close();
  if (typeof showToast === 'function') {
    showToast('Logged out successfully.');
  }
});

// ------------------------------------------------------------
// 5. Refresh saved user from MongoDB on page load
// ------------------------------------------------------------
async function syncSavedUserFromDB() {
  if (!currentUser || !currentUser.userId) return;
  const token = getAuthToken();
  if (!token) {
    setLoggedInUser(null);
    return;
  }

  try {
    const res = await fetch(AUTH_API_URL + '/api/auth/user/' + currentUser.userId, {
      headers: { Authorization: 'Bearer ' + token },
    });
    if (res.ok) {
      const data = await res.json();
      setLoggedInUser(data.user);
    } else if (res.status === 401 || res.status === 403 || res.status === 404) {
      setLoggedInUser(null);
    }
  } catch (err) {
    // Keep cached user if offline
  }
}

// Button & backdrop listeners
authBtnEl.addEventListener('click', () => openAuthDialog('login'));
closeAuthBtnEl.addEventListener('click', () => authDialogEl.close());
tabLoginBtnEl.addEventListener('click', () => switchAuthTab('login'));
tabSignupBtnEl.addEventListener('click', () => switchAuthTab('signup'));

authDialogEl.addEventListener('click', (event) => {
  const rect = authDialogEl.getBoundingClientRect();
  const clickedOutside =
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom;

  if (clickedOutside) {
    authDialogEl.close();
  }
});

updateAuthNavbarButton();
syncSavedUserFromDB();
