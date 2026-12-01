const mongoose = require('mongoose');

const artworkSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, trim: true },
  category: { type: String, default: '原創插畫' },
  story: { type: String, default: '', trim: true },
  imageUrl: { type: String, required: true },
  imageHash: { type: String, default: '' },
  earnedCoins: { type: Number, default: 30 }
}, { timestamps: true });

module.exports = mongoose.model('Artwork', artworkSchema);