const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const User = require('../models/User');
const ShopItem = require('../models/ShopItem');
const authMiddleware = require('../middleware/authMiddleware');
const {
  safeUnlinkUpload,
  cleanupTempFiles,
  isNonEmptyString,
  isFiniteNumber
} = require('../utils/security');

const customModelDir = path.join(__dirname, '../public/uploads/custom_models');
fs.mkdirSync(customModelDir, { recursive: true });

const ALLOWED_MODEL_EXTS = new Set(['.glb', '.gltf']);
const ALLOWED_PLACEMENTS = new Set(['floor', 'tabletop', 'wall', 'ceiling']);

const customStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, customModelDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_MODEL_EXTS.has(ext) ? ext : '.glb';
    const randomPart = crypto.randomBytes(4).toString('hex');
    cb(null, `custom-${req.userId}-${Date.now()}-${randomPart}${safeExt}`);
  }
});

const uploadCustomModel = multer({
  storage: customStorage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_MODEL_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('INVALID_MODEL_FORMAT'));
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

// 確保玩家擁有基本 4 件配備
const ensureStarterEquipment = async (user) => {
  const inventory = Array.isArray(user.inventory) ? [...user.inventory] : [];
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

// 1. 取得房間資料與完整商品目錄: GET /api/room
router.get('/', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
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
    res.status(500).json({ message: '載入房間資料失敗' });
  }
});

// 2. 兌換「自定義 3D 物件」上傳名額（每人限購 1 個）: POST /api/room/buy-custom-quota
router.post('/buy-custom-quota', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    if ((user.customObjectQuota || 0) >= 1) {
      return res.status(400).json({ message: '每位玩家限兌換 1 個自定義 3D 物件名額！' });
    }
    if (user.coins < 12000) {
      return res.status(400).json({ message: '點數不足（需要 ✦ 12000）' });
    }

    // 條件式原子扣款，避免高併發重複兌換
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: req.userId,
        coins: { $gte: 12000 },
        customObjectQuota: { $ne: 1 }
      },
      {
        $inc: { coins: -12000 },
        $set: { customObjectQuota: 1 }
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(400).json({ message: '無法完成兌換，請確認點數與名額狀態' });
    }

    res.json({
      message: '已解鎖自定義 3D 物件名額！請前往房間底部快捷列上傳模型。',
      coins: updatedUser.coins,
      customObjectQuota: 1
    });
  } catch (err) {
    console.error('[POST /api/room/buy-custom-quota 錯誤]:', err);
    res.status(500).json({ message: '兌換失敗，請稍後再試' });
  }
});

// 3. 上傳玩家的 1 個自定義 3D 物件 (.glb / .gltf): POST /api/room/upload-custom
router.post('/upload-custom', authMiddleware, (req, res) => {
  uploadCustomModel.single('modelFile')(req, res, async (uploadErr) => {
    if (uploadErr) {
      if (uploadErr.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: '3D 模型檔案不可超過 15MB 上限' });
      }
      if (uploadErr.message === 'INVALID_MODEL_FORMAT') {
        return res.status(400).json({ message: '僅支援 .glb 或 .gltf 格式的 3D 模型檔案' });
      }
      return res.status(400).json({ message: '模型檔案上傳格式錯誤' });
    }

    try {
      const user = await User.findById(req.userId);
      if (!user) {
        cleanupTempFiles(req.file?.path);
        return res.status(404).json({ message: '找不到使用者' });
      }

      if ((user.customObjectQuota || 0) < 1) {
        cleanupTempFiles(req.file?.path);
        return res.status(403).json({ message: '尚未在點數商城兌換「自定義 3D 物件」名額' });
      }
      if (!req.file) {
        return res.status(400).json({ message: '請選擇 .glb 或 .gltf 檔案' });
      }

      const rawName = req.body?.name;
      if (rawName !== undefined && typeof rawName !== 'string') {
        cleanupTempFiles(req.file.path);
        return res.status(400).json({ message: '擺設名稱格式不正確' });
      }

      const itemName = isNonEmptyString(rawName, 40) ? rawName.trim() : '我的自定義擺設';
      const placementType =
        typeof req.body?.placementType === 'string' && ALLOWED_PLACEMENTS.has(req.body.placementType)
          ? req.body.placementType
          : 'floor';

      let inventory = Array.isArray(user.inventory) ? [...user.inventory] : [];
      let placedFurniture = Array.isArray(user.placedFurniture) ? [...user.placedFurniture] : [];

      if (user.customFurniture?.id) {
        const oldId = user.customFurniture.id;
        safeUnlinkUpload(user.customFurniture.modelUrl);
        inventory = inventory.filter((id) => id !== oldId);
        placedFurniture = placedFurniture.filter((p) => p.itemId !== oldId);
      }

      const customId = `custom_${user._id}_${Date.now()}`;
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
      cleanupTempFiles(req.file?.path);
      console.error('[POST /api/room/upload-custom 錯誤]:', err);
      res.status(500).json({ message: '上傳自定義 3D 物件失敗' });
    }
  });
});

// 4. 購買商店家具: POST /api/room/buy
router.post('/buy', authMiddleware, async (req, res) => {
  try {
    const { itemId } = req.body;
    if (!isNonEmptyString(itemId, 100)) {
      return res.status(400).json({ message: '請提供有效的商品項目編號' });
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    const catalog = await buildFullCatalog(user);
    const target = catalog.find((c) => c.id === itemId.trim());
    if (!target || target.category === 'expansion' || target.category === 'crystal' || target.category === 'mushroom') {
      return res.status(400).json({ message: '無效的家具商品項目' });
    }
    if (target.isStarter || target.isCustom) {
      return res.status(400).json({ message: '此項目無法透過商城重複購買' });
    }
    if (user.coins < target.price) {
      return res.status(400).json({ message: '點數不足' });
    }

    // 條件式原子扣款並加入倉庫
    const updatedUser = await User.findOneAndUpdate(
      { _id: req.userId, coins: { $gte: target.price } },
      { $inc: { coins: -target.price }, $push: { inventory: target.id } },
      { new: true }
    );
    if (!updatedUser) {
      return res.status(400).json({ message: '點數不足或購買條件已變更' });
    }

    res.json({
      message: `成功兌換「${target.name}」`,
      coins: updatedUser.coins,
      inventory: updatedUser.inventory
    });
  } catch (err) {
    console.error('[POST /api/room/buy 錯誤]:', err);
    res.status(500).json({ message: '購買失敗，請稍後再試' });
  }
});

// 5. 房間空間擴建: POST /api/room/expand
router.post('/expand', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    const cost = EXPANSION_COSTS[user.roomLevel];
    if (!cost) return res.status(400).json({ message: '房間已達最大擴建等級' });
    if (user.coins < cost) return res.status(400).json({ message: '點數不足' });

    const updatedUser = await User.findOneAndUpdate(
      { _id: req.userId, roomLevel: user.roomLevel, coins: { $gte: cost } },
      { $inc: { coins: -cost, roomLevel: 1 } },
      { new: true }
    );
    if (!updatedUser) {
      return res.status(400).json({ message: '無法完成擴建，請重新整理後再試' });
    }

    res.json({
      message: `房間成功升級至 Lv.${updatedUser.roomLevel}！`,
      coins: updatedUser.coins,
      roomLevel: updatedUser.roomLevel,
      nextExpansionCost: EXPANSION_COSTS[updatedUser.roomLevel] || null
    });
  } catch (err) {
    console.error('[POST /api/room/expand 錯誤]:', err);
    res.status(500).json({ message: '擴建失敗，請稍後再試' });
  }
});

// 6. 儲存房間家具配置: POST /api/room/save
router.post('/save', authMiddleware, async (req, res) => {
  try {
    const { placedFurniture } = req.body;
    if (!Array.isArray(placedFurniture) || placedFurniture.length > 200) {
      return res.status(400).json({ message: '房間配置資料格式或數量不正確' });
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    // 統計玩家實際擁有的家具數量，避免寫入未持有項目或異常座標
    const ownedCounts = {};
    (user.inventory || []).forEach((id) => {
      ownedCounts[id] = (ownedCounts[id] || 0) + 1;
    });

    const cleanPlaced = [];
    for (const entry of placedFurniture) {
      if (!entry || typeof entry !== 'object' || !isNonEmptyString(entry.itemId, 100)) {
        return res.status(400).json({ message: '家具項目資料無效' });
      }
      const id = entry.itemId.trim();
      if (!ownedCounts[id] || ownedCounts[id] <= 0) {
        return res.status(400).json({ message: '包含尚未擁有的家具項目或數量超過上限' });
      }

      const x = Number(entry.x ?? 0);
      const y = Number(entry.y ?? 0);
      const z = Number(entry.z ?? 0);
      const rotationY = Number(entry.rotationY ?? 0);

      if (
        !isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(z) || !isFiniteNumber(rotationY) ||
        Math.abs(x) > 50 || Math.abs(y) > 50 || Math.abs(z) > 50 || Math.abs(rotationY) > 1000
      ) {
        return res.status(400).json({ message: '家具座標數值超出有效範圍' });
      }

      ownedCounts[id] -= 1;
      cleanPlaced.push({ itemId: id, x, y, z, rotationY });
    }

    await User.updateOne(
      { _id: user._id },
      { $set: { placedFurniture: cleanPlaced } }
    );

    res.json({
      message: '房間配置已保存！',
      placedFurniture: cleanPlaced
    });
  } catch (err) {
    console.error('[POST /api/room/save 錯誤]:', err);
    res.status(500).json({ message: '保存失敗，請稍後再試' });
  }
});

module.exports = router;
