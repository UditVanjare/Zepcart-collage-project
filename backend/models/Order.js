/* Order schema */

const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true },
    name: { type: String, required: true },
    unit: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true },
    userId: { type: String, default: '', trim: true },
    customerName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    paymentMethod: { type: String, default: 'Cash on Delivery' },
    items: [orderItemSchema],
    itemTotal: { type: Number, required: true },
    deliveryFee: { type: Number, required: true },
    handlingFee: { type: Number, required: true },
    grandTotal: { type: Number, required: true },
    etaMinutes: { type: Number, default: 12 },
    status: { type: String, default: 'Confirmed - Packing now' },
    createdAt: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
