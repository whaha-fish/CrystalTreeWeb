const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },

  // --- 時光屋遊戲核心數值 ---
  coins: { type: Number, default: 100 },        // 註冊即贈送 100 初始虛擬點數
  roomLevel: { type: Number, default: 1 },      // 房間擴建等級 (預設 Lv.1)
  
  // 倉庫擁有的家具 ID 清單
  inventory: [{ type: String }],

  // 3D 房間內已擺放的家具座標與旋轉角度
  placedFurniture: [
    {
      itemId: String,
      x: Number,
      y: Number,
      z: Number,
      rotationY: Number
    }
  ],

  // 時光屋培養槽位 (預設開放 2 個槽位)
  cultivationSlots: [
    {
      slotIndex: Number,
      seedType: { type: String, default: null }, // 'crystal' 或 'fungus'
      plantedAt: { type: Date, default: null },
      harvestMinutes: { type: Number, default: 60 }
    }
  ]
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);