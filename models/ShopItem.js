const mongoose = require('mongoose');

const shopItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    // 分類：furniture(家具) | crystal(水晶) | mushroom(發光菌類) | expansion(空間擴建)
    category: {
      type: String,
      enum: ['furniture', 'crystal', 'mushroom', 'expansion'],
      default: 'furniture',
      required: true
    },
    description: {
      type: String,
      default: ''
    },
    price: {
      type: Number,
      required: true,
      min: 0,
      default: 50
    },
    // 3D 模型檔路徑 (.glb) 與商品縮圖路徑 (.png)
    modelUrl: {
      type: String,
      required: true
    },
    thumbnailUrl: {
      type: String,
      default: ''
    },
    // 擺放位置類型：地面(floor) | 牆面(wall) | 桌面(tabletop) | 天花板(ceiling) | 培育盆(planter)
    placementType: {
      type: String,
      enum: ['floor', 'wall', 'tabletop', 'ceiling', 'planter'],
      default: 'floor'
    },
    // 3D 房間網格佔用格數
    gridSize: {
      w: { type: Number, default: 1 },
      d: { type: Number, default: 1 }
    },
    // 水晶與菌類的養成時間與採收點數
    growConfig: {
      growMinutes: { type: Number, default: 10 },
      harvestCoins: { type: Number, default: 30 }
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('ShopItem', shopItemSchema);