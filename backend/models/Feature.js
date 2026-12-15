/* Store feature schema */

const mongoose = require('mongoose');

const featureSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true },
    icon: { type: String, default: '⭐' },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Feature', featureSchema);
