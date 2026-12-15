/* Auto-seed starter catalog data if collections are empty */

const fs = require('fs');
const path = require('path');

const Product = require('./models/Product');
const Category = require('./models/Category');
const Poster = require('./models/Poster');
const Feature = require('./models/Feature');
const Admin = require('./models/Admin');
const { hashPassword } = require('./config/authUtils');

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

  // Ensure default phone-based Admin exists (remove old email-based admin doc if present)
  const adminPhone = process.env.ADMIN_PHONE || '1234512345';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
  await Admin.deleteMany({ phone: { $exists: false } });

  const existingAdmin = await Admin.findOne({ phone: adminPhone });
  if (!existingAdmin) {
    await Admin.create({
      phone: adminPhone,
      name: 'Store Admin',
      passwordHash: hashPassword(adminPassword),
    });
    console.log('Seeded default admin account into MongoDB:', adminPhone);
  }
}

module.exports = seedIfEmpty;
