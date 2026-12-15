/* Product schema */

const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 1 },
    mrp: { type: Number, required: true, min: 1 },
    image: { type: String, default: 'images/milk.jpg' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);
