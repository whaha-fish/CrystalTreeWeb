const express = require('express');
const User = require('../models/User');
const Artwork = require('../models/Artwork');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// 商城家具圖鑑
const FURNITURE_CATALOG = [
  {
    id: 'crystal_lamp',
    name: '星光水晶立燈',
    category: '照明擺飾',
    price: 50,
    color: '#69d28c',
    desc: '散發柔和薄荷綠微光的發光晶柱燈'
  },
  {
    id: 'oak_table',
    name: '胡桃木茶几',
    category: '木作家具',
    price: 80,
    color: '#b07d56',
    desc: '溫潤質感的低矮木桌，適合擺放茶具與書籍'
  },
  {
    id: 'velvet_sofa',
    name: '暮色絲絨沙發',
    category: '休憩座椅',
    price: 120,
    color: '#d896b8',
    desc: '柔軟的玫瑰紫雙人沙發，提升房間療癒度'
  },
  {
    id: 'bookshelf',
    name: '鍊金術書櫃',
    category: '收納櫃體',
    price: 150,
    color: '#8ab4f8',
    desc: '擺滿古老筆記與發光礦石標本的高聳書架'
  },
  {
    id: 'moon_rug',
    name: '星象圓形地毯',
    category: '地面織品',
    price: 60,
    color: '#e5b887',
    desc: '編織著金色星軌圖騰的柔軟圓毯'
  }
];

// 房間擴建費用表 (Lv.1 -> Lv.2 -> Lv.3)
const EXPANSION_COSTS = {
  1: 150, // 升級至 Lv.2 需要 150 點
  2: 300  // 升級至 Lv.3 需要 300 點
};

// 1. 取得房間狀態、倉庫家具、掛牆畫作與商城清單: GET /api/room
router.get('/', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    // 抓取玩家最新上傳的畫作（最多取 2 幅掛在 3D 房間牆上）
    const artworks = await Artwork.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(2);

    res.json({
      coins: user.coins,
      roomLevel: user.roomLevel,
      inventory: user.inventory || [],
      placedFurniture: user.placedFurniture || [],
      artworks,
      catalog: FURNITURE_CATALOG,
      nextExpansionCost: EXPANSION_COSTS[user.roomLevel] || null
    });
  } catch (err) {
    console.error('讀取房間資料失敗:', err);
    res.status(500).json({ message: '讀取房間資料失敗' });
  }
});

// 2. 購買家具: POST /api/room/buy
router.post('/buy', authMiddleware, async (req, res) => {
  try {
    const { itemId } = req.body;
    const item = FURNITURE_CATALOG.find((f) => f.id === itemId);
    if (!item) return res.status(400).json({ message: '找不到此商品' });

    const user = await User.findById(req.userId);
    if (user.coins < item.price) {
      return res.status(400).json({ message: `點數不足！需要 ✦ ${item.price}` });
    }

    user.coins -= item.price;
    user.inventory.push(item.id);
    await user.save();

    res.json({
      message: `已購買「${item.name}」並放入家具倉庫！`,
      coins: user.coins,
      inventory: user.inventory
    });
  } catch (err) {
    res.status(500).json({ message: '購買失敗' });
  }
});

// 3. 空間擴建升級: POST /api/room/expand
router.post('/expand', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    const cost = EXPANSION_COSTS[user.roomLevel];
    if (!cost) {
      return res.status(400).json({ message: '你的時光屋已經擴建至最大坪數囉！' });
    }
    if (user.coins < cost) {
      return res.status(400).json({ message: `點數不足！擴建需要 ✦ ${cost}` });
    }

    user.coins -= cost;
    user.roomLevel += 1;
    await user.save();

    res.json({
      message: `空間擴建成功！目前房間等級為 Lv.${user.roomLevel}`,
      coins: user.coins,
      roomLevel: user.roomLevel,
      nextExpansionCost: EXPANSION_COSTS[user.roomLevel] || null
    });
  } catch (err) {
    res.status(500).json({ message: '擴建失敗' });
  }
});

// 4. 儲存 3D 房間家具擺設位置: POST /api/room/save
router.post('/save', authMiddleware, async (req, res) => {
  try {
    const { placedFurniture } = req.body;
    const user = await User.findById(req.userId);
    user.placedFurniture = placedFurniture || [];
    await user.save();

    res.json({
      message: '3D 房間配置已儲存至雲端！',
      placedFurniture: user.placedFurniture
    });
  } catch (err) {
    res.status(500).json({ message: '儲存配置失敗' });
  }
});

module.exports = router;