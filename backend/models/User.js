/* Customer account schema */

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    // User ID is strictly based on the user's 10-digit phone number
    userId: { type: String, required: true, unique: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    address: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
