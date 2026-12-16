/* Auto-seed starter catalog data if collections are empty */

const fs = require('fs');
const path = require('path');

const Product = require('./models/Product');
const Category = require('./models/Category');
const Poster = require('./models/Poster');
const Feature = require('./models/Feature');
const Admin = require('./models/Admin');
const { hashPassword, normalizePhone } = require('./config/authUtils');

function loadSeedJson(filename) {
  const filePath = path.join(__dirname, 'data', filename);
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

async function seedIfEmpty() {
  const categoryCount = await Category.countDocuments();
  if (categoryCount === 0) {
    await Category.insertMany(loadSeedJson('categories.json'));
    console.log('Seeded initial categories into MongoDB.');
  }

  const productCount = await Product.countDocuments();
  if (productCount === 0) {
    await Product.insertMany(loadSeedJson('products.json'));
    console.log('Seeded initial products into MongoDB.');
  }

  const posterCount = await Poster.countDocuments();
  if (posterCount === 0) {
    await Poster.insertMany(loadSeedJson('posters.json'));
    console.log('Seeded initial hero posters into MongoDB.');
  }

  const featureCount = await Feature.countDocuments();
  if (featureCount === 0) {
    await Feature.insertMany(loadSeedJson('features.json'));
    console.log('Seeded initial store features into MongoDB.');
  }

  // Ensure phone-based Admin exists without seeding weak default credentials in production
  const isProd = process.env.NODE_ENV === 'production';
  const envAdminPhone = normalizePhone(process.env.ADMIN_PHONE);
  const envAdminPassword = process.env.ADMIN_PASSWORD ? String(process.env.ADMIN_PASSWORD) : '';
  await Admin.deleteMany({ phone: { $exists: false } });

  if (envAdminPhone && envAdminPassword) {
    const existingAdmin = await Admin.findOne({ phone: envAdminPhone });
    if (!existingAdmin) {
      await Admin.create({
        phone: envAdminPhone,
        name: 'Store Admin',
        passwordHash: hashPassword(envAdminPassword),
      });
      console.log('Seeded configured admin account into MongoDB:', envAdminPhone);
    }
  } else if (!isProd) {
    const devPhone = '1234512345';
    const existingAdmin = await Admin.findOne({ phone: devPhone });
    if (!existingAdmin) {
      await Admin.create({
        phone: devPhone,
        name: 'Store Admin',
        passwordHash: hashPassword('admin123'),
      });
      console.warn(
        'Seeded default development admin account (set ADMIN_PHONE and ADMIN_PASSWORD before deploying).'
      );
    }
  } else {
    const adminCount = await Admin.countDocuments();
    if (adminCount === 0) {
      console.warn(
        'WARNING: No admin account exists in MongoDB. Set ADMIN_PHONE and ADMIN_PASSWORD to seed one.'
      );
    }
  }
}

module.exports = seedIfEmpty;
