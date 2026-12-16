/* Express and MongoDB backend server */

require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const connectDB = require('./config/db');

const seedIfEmpty = require('./seed');
const {
  normalizePhone,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
} = require('./config/authUtils');

const Product = require('./models/Product');
const Category = require('./models/Category');
const Poster = require('./models/Poster');
const Feature = require('./models/Feature');
const Order = require('./models/Order');
const User = require('./models/User');
const Admin = require('./models/Admin');

const app = express();
const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
const IS_PROD = process.env.NODE_ENV === 'production';
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGIN || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Security headers and configurable CORS
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const requestOrigin = req.headers.origin;
  if (ALLOWED_ORIGINS.length > 0) {
    if (requestOrigin && ALLOWED_ORIGINS.includes(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
    }
  } else if (!IS_PROD) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Lightweight in-memory rate limiter for auth endpoints
const authRateHits = new Map();
function authRateLimiter(req, res, next) {
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 25;
  const now = Date.now();
  const key = (req.ip || 'unknown') + ':' + req.path;

  const entry = authRateHits.get(key);
  if (!entry || now > entry.resetAt) {
    authRateHits.set(key, { count: 1, resetAt: now + windowMs });
    if (authRateHits.size > 5000) {
      for (const [k, v] of authRateHits) {
        if (now > v.resetAt) authRateHits.delete(k);
      }
    }
    return next();
  }

  entry.count += 1;
  if (entry.count > maxAttempts) {
    return res.status(429).json({
      message: 'Too many attempts. Please wait a few minutes and try again.',
    });
  }
  next();
}

// Serve frontend static files
app.use(express.static(FRONTEND_DIR));

// Helper to get next numeric id for a Mongoose model
async function getNextId(Model) {
  const latest = await Model.findOne().sort({ id: -1 });
  return latest ? latest.id + 1 : 1;
}

// Helper to escape user text before creating a RegExp
function escapeRegex(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Revoked token cache for immediate logout invalidation (stateless HMAC tokens survive restarts)
const revokedTokens = new Map();

function getBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
}

function getAuthSession(req) {
  const token = getBearerToken(req);
  if (!token) return null;
  if (revokedTokens.has(token)) return null;

  const payload = verifyToken(token);
  if (!payload) return null;
  return { token, payload };
}

function revokeToken(token, exp) {
  if (!token) return;
  const now = Math.floor(Date.now() / 1000);
  revokedTokens.set(token, exp || now + 7 * 24 * 60 * 60);
  if (revokedTokens.size > 2000) {
    for (const [k, expiresAt] of revokedTokens) {
      if (now >= expiresAt) revokedTokens.delete(k);
    }
  }
}

function isValidAdminRequest(req) {
  const session = getAuthSession(req);
  if (!session || session.payload.role !== 'admin') return null;
  return {
    token: session.token,
    admin: { phone: session.payload.phone, name: session.payload.name },
  };
}

function requireAdmin(req, res, next) {
  const session = isValidAdminRequest(req);
  if (!session) {
    return res.status(401).json({ message: 'Admin login required.' });
  }
  req.admin = session.admin;
  next();
}

// ============================================================
// ADMIN AUTH API (Phone Number + Password in MongoDB)
// ============================================================
function createAdminSession(admin) {
  const adminInfo = { phone: admin.phone, name: admin.name };
  const token = signToken({ role: 'admin', phone: admin.phone, name: admin.name });
  return { token, adminInfo };
}

app.post('/api/admin/login', authRateLimiter, async (req, res) => {
  try {
    const { phone, password } = req.body;
    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone || !password) {
      return res.status(400).json({ message: 'Please enter admin phone number and password.' });
    }

    const admin = await Admin.findOne({ phone: cleanPhone });
    if (!admin || !verifyPassword(password, admin.passwordHash)) {
      return res.status(401).json({ message: 'Invalid admin phone number or password.' });
    }

    const { token, adminInfo } = createAdminSession(admin);

    res.json({
      message: 'Admin login successful!',
      token: token,
      admin: adminInfo,
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ message: 'Could not log in as admin.' });
  }
});

app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({ admin: req.admin });
});

app.post('/api/admin/logout', (req, res) => {
  const session = getAuthSession(req);
  if (session) {
    revokeToken(session.token, session.payload.exp);
  }
  res.json({ message: 'Logged out.' });
});

// ============================================================
// AUTH & USER PROFILE API (User ID = Phone Number)
// ============================================================
app.post('/api/auth/signup', authRateLimiter, async (req, res) => {
  try {
    const { fullName, phone, address, password } = req.body;
    const cleanPhone = normalizePhone(phone);

    if (!fullName || !cleanPhone || !address || !password) {
      return res.status(400).json({
        message: 'Please fill in full name, phone number, delivery address, and password.',
      });
    }

    if (cleanPhone.length !== 10) {
      return res.status(400).json({
        message: 'Please enter a valid 10-digit phone number.',
      });
    }

    if (password.length < 4) {
      return res.status(400).json({
        message: 'Password must be at least 4 characters long.',
      });
    }

    // User ID is strictly based on the phone number
    const existing = await User.findOne({ userId: cleanPhone });
    if (existing) {
      return res.status(400).json({
        message: 'An account with this phone number already exists. Please log in.',
      });
    }

    const user = await User.create({
      userId: cleanPhone,
      fullName: fullName.trim(),
      phone: cleanPhone,
      address: address.trim(),
      passwordHash: hashPassword(password),
    });

    const token = signToken({ role: 'user', userId: user.userId });

    res.status(201).json({
      message: 'Account created successfully!',
      token: token,
      user: {
        userId: user.userId,
        fullName: user.fullName,
        phone: user.phone,
        address: user.address,
      },
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ message: 'Could not create account.' });
  }
});

app.post('/api/auth/login', authRateLimiter, async (req, res) => {
  try {
    const { phone, password } = req.body;
    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone || !password) {
      return res.status(400).json({
        message: 'Please enter your phone number and password.',
      });
    }

    if (cleanPhone.length !== 10) {
      return res.status(400).json({
        message: 'Please enter a valid 10-digit phone number.',
      });
    }

    // Check if logging in with the Admin phone number + password
    const admin = await Admin.findOne({ phone: cleanPhone });
    if (admin && verifyPassword(password, admin.passwordHash)) {
      const { token, adminInfo } = createAdminSession(admin);
      return res.json({
        message: 'Admin logged in successfully!',
        isAdmin: true,
        token: token,
        admin: adminInfo,
        user: {
          userId: admin.phone,
          fullName: admin.name,
          phone: admin.phone,
          address: 'Store Admin Account',
        },
      });
    }

    const user = await User.findOne({ userId: cleanPhone });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({
        message: 'Invalid phone number or password.',
      });
    }

    const token = signToken({ role: 'user', userId: user.userId });

    res.json({
      message: 'Logged in successfully!',
      isAdmin: false,
      token: token,
      user: {
        userId: user.userId,
        fullName: user.fullName,
        phone: user.phone,
        address: user.address,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Could not log in.' });
  }
});

app.get('/api/auth/user/:userId', async (req, res) => {
  try {
    const cleanPhone = normalizePhone(req.params.userId);
    const session = getAuthSession(req);
    if (!session) {
      return res.status(401).json({ message: 'Authentication required.' });
    }
    const isOwner = session.payload.role === 'user' && session.payload.userId === cleanPhone;
    const isAdminUser = session.payload.role === 'admin' && session.payload.phone === cleanPhone;
    if (!isOwner && !isAdminUser) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const user = await User.findOne({ userId: cleanPhone });

    if (user) {
      return res.json({
        isAdmin: false,
        user: {
          userId: user.userId,
          fullName: user.fullName,
          phone: user.phone,
          address: user.address,
        },
      });
    }

    const admin = await Admin.findOne({ phone: cleanPhone });
    if (admin) {
      return res.json({
        isAdmin: true,
        user: {
          userId: admin.phone,
          fullName: admin.name,
          phone: admin.phone,
          address: 'Store Admin Account',
        },
      });
    }

    return res.status(404).json({ message: 'User not found.' });
  } catch (error) {
    console.error('Profile fetch error:', error);
    res.status(500).json({ message: 'Could not load user details.' });
  }
});

app.put('/api/auth/user/:userId', async (req, res) => {
  try {
    const cleanPhone = normalizePhone(req.params.userId);
    const session = getAuthSession(req);
    if (!session) {
      return res.status(401).json({ message: 'Authentication required.' });
    }
    if (session.payload.role !== 'user' || session.payload.userId !== cleanPhone) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const { fullName, address } = req.body;

    if (!fullName || !address) {
      return res.status(400).json({
        message: 'Full name and delivery address cannot be empty.',
      });
    }

    const updated = await User.findOneAndUpdate(
      { userId: cleanPhone },
      { fullName: fullName.trim(), address: address.trim() },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ message: 'User not found.' });
    }

    res.json({
      message: 'Delivery details updated!',
      user: {
        userId: updated.userId,
        fullName: updated.fullName,
        phone: updated.phone,
        address: updated.address,
      },
    });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ message: 'Could not update delivery details.' });
  }
});

// Lightweight health check endpoint for cloud deployment hosts
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'Zepcart' });
});

// ============================================================
// PRODUCTS API (MongoDB)
// ============================================================
app.get('/api/products', async (req, res) => {
  try {
    const filter = {};
    const category = req.query.category;
    const search = req.query.search;

    if (category && category !== 'All') {
      filter.category = new RegExp('^' + escapeRegex(category.trim()) + '$', 'i');
    }

    if (search && search.trim() !== '') {
      const keyword = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: keyword }, { category: keyword }];
    }

    const products = await Product.find(filter).sort({ id: 1 });
    res.json(products);
  } catch (error) {
    console.error('Error reading products:', error);
    res.status(500).json({ message: 'Could not load products.' });
  }
});

app.post('/api/products', requireAdmin, async (req, res) => {
  try {
    const { name, category, unit, price, mrp, image } = req.body;

    if (!name || !category || !unit || !price) {
      return res.status(400).json({
        message: 'Please fill in product name, category, unit, and price.',
      });
    }

    const sellingPrice = Number(price);
    const originalMrp = mrp ? Number(mrp) : sellingPrice;

    if (Number.isNaN(sellingPrice) || sellingPrice <= 0) {
      return res.status(400).json({ message: 'Price must be a valid positive number.' });
    }

    const newProduct = await Product.create({
      id: await getNextId(Product),
      name: name.trim(),
      category: category.trim(),
      unit: unit.trim(),
      price: sellingPrice,
      mrp: originalMrp >= sellingPrice ? originalMrp : sellingPrice,
      image: image && image.trim() !== '' ? image.trim() : 'images/milk.jpg',
    });

    res.status(201).json({ message: 'Product added!', product: newProduct });
  } catch (error) {
    console.error('Error adding product:', error);
    res.status(500).json({ message: 'Could not save product.' });
  }
});

app.delete('/api/products/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await Product.findOneAndDelete({ id: Number(req.params.id) });
    if (!deleted) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    res.json({ message: 'Product deleted.' });
  } catch (error) {
    console.error('Error deleting product:', error);
    res.status(500).json({ message: 'Could not delete product.' });
  }
});

// ============================================================
// CATEGORIES API (MongoDB)
// ============================================================
app.get('/api/categories', async (req, res) => {
  try {
    const categories = await Category.find().sort({ id: 1 });
    res.json(categories);
  } catch (error) {
    console.error('Error loading categories:', error);
    res.status(500).json({ message: 'Could not load categories.' });
  }
});

app.post('/api/categories', requireAdmin, async (req, res) => {
  try {
    const { name, image } = req.body;
    if (!name || name.trim() === '') {
      return res.status(400).json({ message: 'Category name is required.' });
    }

    const existing = await Category.findOne({
      name: new RegExp('^' + escapeRegex(name.trim()) + '$', 'i'),
    });

    if (existing) {
      return res.status(400).json({ message: 'This category already exists.' });
    }

    const newCategory = await Category.create({
      id: await getNextId(Category),
      name: name.trim(),
      image: image && image.trim() !== '' ? image.trim() : 'images/milk.jpg',
    });

    res.status(201).json({ message: 'Category added!', category: newCategory });
  } catch (error) {
    console.error('Error adding category:', error);
    res.status(500).json({ message: 'Could not save category.' });
  }
});

app.delete('/api/categories/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await Category.findOneAndDelete({ id: Number(req.params.id) });
    if (!deleted) {
      return res.status(404).json({ message: 'Category not found.' });
    }
    res.json({ message: 'Category deleted.' });
  } catch (error) {
    console.error('Error deleting category:', error);
    res.status(500).json({ message: 'Could not delete category.' });
  }
});

// ============================================================
// HERO POSTERS API (MongoDB)
// ============================================================
app.get('/api/posters', async (req, res) => {
  try {
    const posters = await Poster.find().sort({ id: 1 });
    res.json(posters);
  } catch (error) {
    console.error('Error loading posters:', error);
    res.status(500).json({ message: 'Could not load posters.' });
  }
});

app.post('/api/posters', requireAdmin, async (req, res) => {
  try {
    const { badge, title, subtitle, ctaText, targetCategory, image, theme } = req.body;
    if (!title || !subtitle) {
      return res.status(400).json({ message: 'Poster title and subtitle are required.' });
    }

    const newPoster = await Poster.create({
      id: await getNextId(Poster),
      badge: badge && badge.trim() !== '' ? badge.trim() : 'FEATURED OFFER',
      title: title.trim(),
      subtitle: subtitle.trim(),
      ctaText: ctaText && ctaText.trim() !== '' ? ctaText.trim() : 'Shop Now →',
      targetCategory: targetCategory && targetCategory.trim() !== '' ? targetCategory.trim() : 'All',
      image: image && image.trim() !== '' ? image.trim() : 'images/hero-poster-1.jpg',
      theme: theme === 'dark' ? 'dark' : 'light',
    });

    res.status(201).json({ message: 'Hero poster added!', poster: newPoster });
  } catch (error) {
    console.error('Error adding poster:', error);
    res.status(500).json({ message: 'Could not save poster.' });
  }
});

app.delete('/api/posters/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await Poster.findOneAndDelete({ id: Number(req.params.id) });
    if (!deleted) {
      return res.status(404).json({ message: 'Poster not found.' });
    }
    res.json({ message: 'Poster deleted.' });
  } catch (error) {
    console.error('Error deleting poster:', error);
    res.status(500).json({ message: 'Could not delete poster.' });
  }
});

// ============================================================
// STORE FEATURES API (MongoDB)
// ============================================================
app.get('/api/features', async (req, res) => {
  try {
    const features = await Feature.find().sort({ id: 1 });
    res.json(features);
  } catch (error) {
    console.error('Error loading features:', error);
    res.status(500).json({ message: 'Could not load features.' });
  }
});

app.post('/api/features', requireAdmin, async (req, res) => {
  try {
    const { icon, title, subtitle } = req.body;
    if (!title || !subtitle) {
      return res.status(400).json({ message: 'Feature title and subtitle are required.' });
    }

    const newFeature = await Feature.create({
      id: await getNextId(Feature),
      icon: icon && icon.trim() !== '' ? icon.trim() : '⭐',
      title: title.trim(),
      subtitle: subtitle.trim(),
    });

    res.status(201).json({ message: 'Feature added!', feature: newFeature });
  } catch (error) {
    console.error('Error adding feature:', error);
    res.status(500).json({ message: 'Could not save feature.' });
  }
});

app.delete('/api/features/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await Feature.findOneAndDelete({ id: Number(req.params.id) });
    if (!deleted) {
      return res.status(404).json({ message: 'Feature not found.' });
    }
    res.json({ message: 'Feature deleted.' });
  } catch (error) {
    console.error('Error deleting feature:', error);
    res.status(500).json({ message: 'Could not delete feature.' });
  }
});

// ============================================================
// ORDERS API (MongoDB)
// ============================================================
app.get('/api/orders', async (req, res) => {
  try {
    const session = getAuthSession(req);
    const filter = {};

    if (req.query.userId) {
      const targetUserId = normalizePhone(req.query.userId);
      if (!session) {
        return res.status(401).json({ message: 'Login required to view order history.' });
      }
      const isAuthorized =
        session.payload.role === 'admin' ||
        (session.payload.role === 'user' && session.payload.userId === targetUserId);
      if (!isAuthorized) {
        return res.status(403).json({ message: 'Access denied.' });
      }
      filter.userId = targetUserId;
    } else if (req.query.orderId) {
      const targetOrderId = String(req.query.orderId).trim();
      if (!session) {
        return res.status(401).json({ message: 'Authorization required to view this order.' });
      }
      if (session.payload.role === 'order') {
        if (session.payload.orderId !== targetOrderId) {
          return res.status(403).json({ message: 'Access denied.' });
        }
      } else if (session.payload.role === 'user') {
        filter.userId = session.payload.userId;
      } else if (session.payload.role !== 'admin') {
        return res.status(403).json({ message: 'Access denied.' });
      }
      filter.orderId = targetOrderId;
    } else if (!isValidAdminRequest(req)) {
      return res.status(401).json({ message: 'Admin login required to view all orders.' });
    }

    const orders = await Order.find(filter).sort({ _id: -1 });
    res.json(orders);
  } catch (error) {
    console.error('Error reading orders:', error);
    res.status(500).json({ message: 'Could not load orders.' });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const { userId, customerName, phone, address, paymentMethod, items } = req.body;
    const cleanPhone = normalizePhone(phone);

    if (!customerName || !phone || !address) {
      return res.status(400).json({
        message: 'Please fill in your name, phone number, and delivery address.',
      });
    }

    if (cleanPhone.length !== 10) {
      return res.status(400).json({
        message: 'Please enter a valid 10-digit phone number.',
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        message: 'Your cart is empty. Add at least one item before ordering.',
      });
    }

    const catalog = await Product.find();
    const orderItems = [];
    let itemTotal = 0;

    for (const cartItem of items) {
      const product = catalog.find((p) => p.id === Number(cartItem.id));
      const qty = Number(cartItem.quantity);

      if (!product || !Number.isInteger(qty) || qty < 1) {
        return res.status(400).json({ message: 'Invalid item in cart.' });
      }

      const lineTotal = product.price * qty;
      itemTotal += lineTotal;

      orderItems.push({
        id: product.id,
        name: product.name,
        unit: product.unit,
        price: product.price,
        quantity: qty,
        lineTotal: lineTotal,
      });
    }

    const deliveryFee = itemTotal >= 199 ? 0 : 25;
    const handlingFee = 5;
    const grandTotal = itemTotal + deliveryFee + handlingFee;

    const session = getAuthSession(req);
    const orderUserId =
      session && session.payload.role === 'user'
        ? session.payload.userId
        : userId
          ? normalizePhone(userId)
          : cleanPhone;

    const generatedOrderId =
      'ZPC' +
      Date.now().toString(36).toUpperCase() +
      crypto.randomBytes(2).toString('hex').toUpperCase();

    const newOrder = await Order.create({
      orderId: generatedOrderId,
      userId: orderUserId,
      customerName: customerName.trim(),
      phone: cleanPhone,
      address: address.trim(),
      paymentMethod: paymentMethod || 'Cash on Delivery',
      items: orderItems,
      itemTotal: itemTotal,
      deliveryFee: deliveryFee,
      handlingFee: handlingFee,
      grandTotal: grandTotal,
      etaMinutes: 12,
      status: 'Confirmed - Packing now',
      createdAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
    });

    const orderToken = signToken(
      { role: 'order', orderId: newOrder.orderId },
      7 * 24 * 60 * 60
    );

    res.status(201).json({
      message: 'Order placed successfully! Delivering soon.',
      order: newOrder,
      orderToken: orderToken,
    });
  } catch (error) {
    console.error('Error saving order:', error);
    res.status(500).json({ message: 'Could not place order.' });
  }
});

app.patch('/api/orders/:orderId', requireAdmin, async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body;

    if (!status || !String(status).trim()) {
      return res.status(400).json({ message: 'Order status is required.' });
    }

    const order = await Order.findOneAndUpdate(
      { orderId: orderId },
      { status: String(status).trim() },
      { new: true }
    );

    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    res.json({ message: 'Order status updated.', order: order });
  } catch (error) {
    console.error('Error updating order:', error);
    res.status(500).json({ message: 'Could not update order.' });
  }
});

// JSON 404 for unknown API endpoints
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'API endpoint not found.' });
});

// Connect to MongoDB, seed starter data if empty, then start Express
async function startServer() {
  await connectDB();
  await seedIfEmpty();

  app.listen(PORT, () => {
    console.log('Zepcart server is running at http://localhost:' + PORT);
  });
}

startServer();
