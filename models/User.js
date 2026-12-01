const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, default: null },
  provider: { type: String, default: 'local' },
  googleId: { type: String, default: null },

  // --- 時光屋遊戲核心數值 ---
  coins: { type: Number, default: 100 },
  roomLevel: { type: Number, default: 1 },
  hasStarterPack: { type: Boolean, default: false },
  customObjectQuota: { type: Number, default: 0 },
  inventory: [{ type: String }],
  placedFurniture: [
    {
      itemId: String,
      x: Number,
      y: Number,
      z: Number,
      rotationY: Number
    }
  ],
  cultivationSlots: [
    {
      slotIndex: Number,
      seedType: { type: String, default: null },
      plantedAt: { type: Date, default: null },
      harvestMinutes: { type: Number, default: 60 }
    }
  ],
  customObjectQuota: { type: Number, default: 0 },
  customFurniture: {
    id: { type: String, default: '' },
    name: { type: String, default: '' },
    modelUrl: { type: String, default: '' },
    placementType: { type: String, default: 'floor' }
  },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);