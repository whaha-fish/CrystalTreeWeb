const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, default: null }, // 第三方登入使用者不需密碼
  provider: { type: String, default: 'local' }, // 'local' 或 'google'
  googleId: { type: String, default: null },

  // --- 時光屋遊戲核心數值 ---
  coins: { type: Number, default: 100 },
  roomLevel: { type: Number, default: 1 },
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
  ]
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);