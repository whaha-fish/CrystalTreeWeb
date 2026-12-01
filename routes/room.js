const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ShopItem = require('../models/ShopItem');

// 直接使用 jsonwebtoken 驗證登入 Token（相容所有 middleware 檔名與 JWT 格式）
const auth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || req.header('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return res.status(401).json({ message: '未提供驗證 Token' });
    }
    const decoded = process.env.JWT_SECRET
      ? jwt.verify(token, process.env.JWT_SECRET)
      : jwt.decode(token);

    if (!decoded) {
      return res.status(401).json({ message: '無效的 Token' });
    }
    req.user = decoded.user || decoded;
    next();
  } catch (err) {
    console.error('[room.js auth 錯誤]:', err.message);
    return res.status(401).json({ message: 'Token 驗證失敗', error: err.message });
  }
};

const customModelDir = path.join(__dirname, '../public/uploads/custom_models');
fs.mkdirSync(customModelDir, { recursive: true });

const customStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, customModelDir),
  filename: (req, file, cb) => {
    const uid = req.user.id || req.user.userId || req.user._id || 'user';
    const ext = path.extname(file.originalname).toLowerCase() || '.glb';
    cb(null, `custom-${uid}-${Date.now()}${ext}`);
  }
});

const uploadCustomModel = multer({
  storage: customStorage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.glb' || ext === '.gltf') {
      cb(null, true);
    } else {
      cb(new Error('僅支援 .glb 或 .gltf 格式的 3D 模型檔案'));
    }
  }
});

const BASE_CATALOG = [
  { id: 'starter_table', name: '原木小茶桌', category: 'furniture', price: 0, placementType: 'floor', isStarter: true, desc: '溫潤木質小方桌，可擺放玻璃培養皿。' },
  { id: 'starter_cloche', name: '神秘時光屋培養皿', category: 'furniture', price: 0, placementType: 'tabletop', isStarter: true, desc: '內含發光晶種的玻璃罩，點擊可進入神秘時光屋。' },
  { id: 'starter_easel', name: '木質展示畫架', category: 'furniture', price: 0, placementType: 'floor', isStarter: true, desc: '展示你的繪畫作品，點擊可進入專屬創作畫廊。' },
  { id: 'starter_basket', name: '編織手提點數籃', category: 'furniture', price: 0, placementType: 'floor', isStarter: true, desc: '精緻編織小籃，點擊可開啟點數商城。' }
];

const DEFAULT_PLACED = [
  { itemId: 'starter_table', x: -0.8, y: 0, z: 1.2, rotationY: 0 },
  { itemId: 'starter_cloche', x: -0.8, y: 0.56, z: 1.2, rotationY: 0 },
  { itemId: 'starter_easel', x: 1.5, y: 0, z: 0.8, rotationY: -0.5 },
  { itemId: 'starter_basket', x: -1.4, y: 0, z: -0.8, rotationY: 0.3 }
];

const EXPANSION_COSTS = { 1: 300, 2: 750, 3: 1500 };

const findAuthUser = async (req) => {
  const uid = req.user?.id || req.user?.userId || req.user?._id;
  if (!uid) return null;
  return await User.findById(uid);
};

// 確保玩家擁有基本 4 件配備（使用 updateOne 避免觸發其他欄位驗證錯誤）
const ensureStarterEquipment = async (user) => {
  let inventory = Array.isArray(user.inventory) ? [...user.inventory] : [];
  let placedFurniture = Array.isArray(user.placedFurniture) ? [...user.placedFurniture] : [];
  let changed = false;

  BASE_CATALOG.forEach((b) => {
    if (!inventory.includes(b.id)) {
      inventory.push(b.id);
      changed = true;
    }
  });

  if (placedFurniture.length === 0) {
    placedFurniture = JSON.parse(JSON.stringify(DEFAULT_PLACED));
    changed = true;
  }

  if (changed) {
    await User.updateOne(
      { _id: user._id },
      { $set: { inventory, placedFurniture } }
    );
    user.inventory = inventory;
    user.placedFurniture = placedFurniture;
  }
};

const buildFullCatalog = async (user) => {
  const dbItems = await ShopItem.find().sort({ createdAt: -1 });
  const mappedDbItems = dbItems.map((item) => ({
    id: item._id.toString(),
    name: item.name,
    category: item.category,
    price: item.price,
    desc: item.description,
    description: item.description,
    modelUrl: item.modelUrl,
    thumbnailUrl: item.thumbnailUrl,
    placementType: item.placementType || 'floor',
    gridSize: item.gridSize,
    growMinutes: item.growConfig?.growMinutes || 10,
    harvestCoins: item.growConfig?.harvestCoins || 30
  }));

  const fullList = [...BASE_CATALOG, ...mappedDbItems];

  if (user?.customFurniture?.id && user?.customFurniture?.modelUrl) {
    fullList.push({
      id: user.customFurniture.id,
      name: `✨ ${user.customFurniture.name}`,
      category: 'furniture',
      price: 0,
      isCustom: true,
      modelUrl: user.customFurniture.modelUrl,
      placementType: user.customFurniture.placementType || 'floor',
      desc: '玩家專屬上傳的自定義 3D 裝飾物件'
    });
  }

  return fullList;
};

// 1. 取得房間資料與完整商品目錄
router.get('/', auth, async (req, res) => {
  try {
    const user = await findAuthUser(req);
    if (!user) {
      console.error('[GET /api/room] 找不到使用者, req.user =', req.user);
      return res.status(404).json({ message: '找不到使用者' });
    }

    await ensureStarterEquipment(user);
    const catalog = await buildFullCatalog(user);

    res.json({
      coins: user.coins,
      roomLevel: user.roomLevel,
      customObjectQuota: user.customObjectQuota || 0,
      customFurniture: user.customFurniture?.id ? user.customFurniture : null,
      inventory: user.inventory,
      placedFurniture: user.placedFurniture,
      catalog,
      nextExpansionCost: EXPANSION_COSTS[user.roomLevel] || null
    });
  } catch (err) {
    console.error('[GET /api/room 錯誤]:', err);
    res.status(500).json({ message: '載入房間資料失敗', error: err.message });
  }
});

// 2. 兌換「自定義 3D 物件」上傳名額（每人限購 1 個）
router.post('/buy-custom-quota', auth, async (req, res) => {
  try {
    const user = await findAuthUser(req);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    if ((user.customObjectQuota || 0) >= 1) {
      return res.status(400).json({ message: '每位玩家限兌換 1 個自定義 3D 物件名額！' });
    }
    if (user.coins < 12000) {
      return res.status(400).json({ message: '點數不足（需要 ✦ 12000）' });
    }

    const newCoins = user.coins - 12000;
    await User.updateOne(
      { _id: user._id },
      { $set: { coins: newCoins, customObjectQuota: 1 } }
    );

    res.json({
      message: '已解鎖自定義 3D 物件名額！請前往房間底部快捷列上傳模型。',
      coins: newCoins,
      customObjectQuota: 1
    });
  } catch (err) {
    res.status(500).json({ message: '兌換失敗', error: err.message });
  }
});

// 3. 上傳玩家的 1 個自定義 3D 物件 (.glb / .gltf)
router.post('/upload-custom', auth, uploadCustomModel.single('modelFile'), async (req, res) => {
  try {
    const user = await findAuthUser(req);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    if ((user.customObjectQuota || 0) < 1) {
      return res.status(403).json({ message: '尚未在點數商城兌換「自定義 3D 物件」名額' });
    }
    if (!req.file) {
      return res.status(400).json({ message: '請選擇 .glb 或 .gltf 檔案' });
    }

    let inventory = Array.isArray(user.inventory) ? [...user.inventory] : [];
    let placedFurniture = Array.isArray(user.placedFurniture) ? [...user.placedFurniture] : [];

    if (user.customFurniture?.id) {
      const oldId = user.customFurniture.id;
      if (user.customFurniture.modelUrl) {
        const oldPath = path.join(__dirname, '../public', user.customFurniture.modelUrl);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      inventory = inventory.filter((id) => id !== oldId);
      placedFurniture = placedFurniture.filter((p) => p.itemId !== oldId);
    }

    const customId = `custom_${user._id}_${Date.now()}`;
    const itemName = (req.body.name || '').trim() || '我的自定義擺設';
    const placementType = ['floor', 'tabletop', 'wall', 'ceiling'].includes(req.body.placementType)
      ? req.body.placementType
      : 'floor';

    const customFurniture = {
      id: customId,
      name: itemName,
      modelUrl: `/uploads/custom_models/${req.file.filename}`,
      placementType
    };
    inventory.push(customId);

    await User.updateOne(
      { _id: user._id },
      { $set: { customFurniture, inventory, placedFurniture } }
    );

    user.customFurniture = customFurniture;
    const catalog = await buildFullCatalog(user);

    res.json({
      message: `已成功上傳「${itemName}」並放入倉庫！`,
      customFurniture,
      inventory,
      placedFurniture,
      catalog
    });
  } catch (err) {
    res.status(500).json({ message: '上傳自定義 3D 物件失敗', error: err.message });
  }
});

// 4. 購買商店家具
router.post('/buy', auth, async (req, res) => {
  try {
    const { itemId } = req.body;
    const user = await findAuthUser(req);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    const catalog = await buildFullCatalog(user);
    const target = catalog.find((c) => c.id === itemId);
    if (!target || target.category === 'expansion') {
      return res.status(400).json({ message: '無效的商品項目' });
    }
    if (user.coins < target.price) {
      return res.status(400).json({ message: '點數不足' });
    }

    const newCoins = user.coins - target.price;
    const inventory = [...(user.inventory || []), target.id];

    await User.updateOne(
      { _id: user._id },
      { $set: { coins: newCoins, inventory } }
    );

    res.json({
      message: `成功兌換「${target.name}」`,
      coins: newCoins,
      inventory
    });
  } catch (err) {
    res.status(500).json({ message: '購買失敗', error: err.message });
  }
});

// 5. 房間空間擴建
router.post('/expand', auth, async (req, res) => {
  try {
    const user = await findAuthUser(req);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    const cost = EXPANSION_COSTS[user.roomLevel];
    if (!cost) return res.status(400).json({ message: '房間已達最大擴建等級' });
    if (user.coins < cost) return res.status(400).json({ message: '點數不足' });

    const newCoins = user.coins - cost;
    const newLevel = user.roomLevel + 1;

    await User.updateOne(
      { _id: user._id },
      { $set: { coins: newCoins, roomLevel: newLevel } }
    );

    res.json({
      message: `房間成功升級至 Lv.${newLevel}！`,
      coins: newCoins,
      roomLevel: newLevel,
      nextExpansionCost: EXPANSION_COSTS[newLevel] || null
    });
  } catch (err) {
    res.status(500).json({ message: '擴建失敗', error: err.message });
  }
});

// 6. 儲存房間家具配置
router.post('/save', auth, async (req, res) => {
  try {
    const { placedFurniture } = req.body;
    const user = await findAuthUser(req);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    const cleanPlaced = Array.isArray(placedFurniture) ? placedFurniture : [];
    await User.updateOne(
      { _id: user._id },
      { $set: { placedFurniture: cleanPlaced } }
    );

    res.json({
      message: '房間配置已保存！',
      placedFurniture: cleanPlaced
    });
  } catch (err) {
    res.status(500).json({ message: '保存失敗', error: err.message });
  }
});

module.exports = router;