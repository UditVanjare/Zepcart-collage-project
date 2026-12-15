/* Category schema */

const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true },
    name: { type: String, required: true, unique: true, trim: true },
    image: { type: String, default: 'images/milk.jpg' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Category', categorySchema);
