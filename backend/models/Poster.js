/* Hero poster schema */

const mongoose = require('mongoose');

const posterSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true },
    badge: { type: String, default: 'FEATURED OFFER' },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, required: true, trim: true },
    ctaText: { type: String, default: 'Shop Now →' },
    targetCategory: { type: String, default: 'All' },
    image: { type: String, default: 'images/hero-poster-1.jpg' },
    theme: { type: String, enum: ['light', 'dark'], default: 'light' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Poster', posterSchema);
