const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ShopItem = require('../models/ShopItem');
const {
  safeUnlinkUpload,
  cleanupTempFiles,
  isValidObjectId,
  isNonEmptyString,
  isFiniteNumber
} = require('../utils/security');

const modelDir = path.join(__dirname, '../public/uploads/models');
const thumbDir = path.join(__dirname, '../public/uploads/thumbnails');
fs.mkdirSync(modelDir, { recursive: true });
fs.mkdirSync(thumbDir, { recursive: true });

const ALLOWED_MODEL_EXTS = new Set(['.glb', '.gltf']);
const ALLOWED_THUMB_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_CATEGORIES = new Set(['furniture', 'crystal', 'mushroom', 'expansion']);
const ALLOWED_PLACEMENTS = new Set(['floor', 'wall', 'tabletop', 'ceiling', 'planter']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'modelFile') {
      cb(null, modelDir);
    } else {
      cb(null, thumbDir);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt =
      file.fieldname === 'modelFile'
        ? (ALLOWED_MODEL_EXTS.has(ext) ? ext : '.glb')
        : (ALLOWED_THUMB_EXTS.has(ext) ? ext : '.png');
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    cb(null, `${file.fieldname}-${uniqueSuffix}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 單檔最大 20MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.fieldname === 'modelFile') {
      return ALLOWED_MODEL_EXTS.has(ext) ? cb(null, true) : cb(new Error('INVALID_MODEL_FORMAT'));
    }
    if (file.fieldname === 'thumbnailFile') {
      return ALLOWED_THUMB_EXTS.has(ext) ? cb(null, true) : cb(new Error('INVALID_THUMB_FORMAT'));
    }
    return cb(new Error('INVALID_FIELD'));
  }
});

// 驗證開發者金鑰中介函式（金鑰集中於 .env 的 DEV_API_KEY）
const checkDevKey = (req, res, next) => {
  const expectedKey = process.env.DEV_API_KEY;
  if (!expectedKey) {
    return res.status(503).json({ message: '開發者上架功能尚未設定驗證金鑰' });
  }

  const devKey = req.headers['x-dev-key'];
  if (typeof devKey !== 'string') {
    return res.status(403).json({ message: '開發者驗證金鑰錯誤' });
  }

  const actualBuf = Buffer.from(devKey, 'utf8');
  const expectedBuf = Buffer.from(expectedKey, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return res.status(403).json({ message: '開發者驗證金鑰錯誤' });
  }
  next();
};

// 1. [主網站商店與 Studio 管理用] 取得所有上架商品: GET /api/shop
router.get('/', async (req, res) => {
  try {
    const filter = {};
    const category = req.query.category;
    if (typeof category === 'string' && category !== 'all') {
      if (!ALLOWED_CATEGORIES.has(category)) {
        return res.status(400).json({ message: '無效的商品分類篩選條件' });
      }
      filter.category = category;
    }
    const items = await ShopItem.find(filter).sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    console.error('[GET /api/shop 錯誤]:', err);
    res.status(500).json({ message: '讀取商店商品失敗' });
  }
});

// 2. [外部 3D 工具用] 先驗證開發者金鑰再接收 .glb 模型與縮圖: POST /api/shop/dev/publish
router.post('/dev/publish', checkDevKey, (req, res) => {
  upload.fields([
    { name: 'modelFile', maxCount: 1 },
    { name: 'thumbnailFile', maxCount: 1 }
  ])(req, res, async (uploadErr) => {
    if (uploadErr) {
      if (uploadErr.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: '上傳檔案超過 20MB 大小限制' });
      }
      return res.status(400).json({ message: '上傳檔案格式不正確（僅支援 .glb/.gltf 與圖片縮圖）' });
    }

    const uploadedPaths = [
      req.files?.modelFile?.[0]?.path,
      req.files?.thumbnailFile?.[0]?.path
    ];

    try {
      if (!req.files || !req.files.modelFile?.[0]) {
        cleanupTempFiles(uploadedPaths);
        return res.status(400).json({ message: '缺少 3D 模型檔案 (.glb / .gltf)' });
      }

      const category = typeof req.body.category === 'string' && ALLOWED_CATEGORIES.has(req.body.category)
        ? req.body.category
        : 'furniture';
      const placementType = typeof req.body.placementType === 'string' && ALLOWED_PLACEMENTS.has(req.body.placementType)
        ? req.body.placementType
        : 'floor';

      const name = isNonEmptyString(req.body.name, 80) ? req.body.name.trim() : '未命名物件';
      const description = typeof req.body.description === 'string' ? req.body.description.trim().slice(0, 500) : '';

      const price = req.body.price !== undefined ? Number(req.body.price) : 50;
      const gridW = req.body.gridW !== undefined ? Number(req.body.gridW) : 1;
      const gridD = req.body.gridD !== undefined ? Number(req.body.gridD) : 1;
      const growMinutes = req.body.growMinutes !== undefined ? Number(req.body.growMinutes) : 10;
      const harvestCoins = req.body.harvestCoins !== undefined ? Number(req.body.harvestCoins) : 30;

      if (
        !isFiniteNumber(price) || price < 0 ||
        !isFiniteNumber(gridW) || gridW < 1 ||
        !isFiniteNumber(gridD) || gridD < 1 ||
        !isFiniteNumber(growMinutes) || growMinutes <= 0 ||
        !isFiniteNumber(harvestCoins) || harvestCoins < 0
      ) {
        cleanupTempFiles(uploadedPaths);
        return res.status(400).json({ message: '商品數值欄位必須為有效的正數' });
      }

      const modelFilename = req.files.modelFile[0].filename;
      const thumbFilename = req.files.thumbnailFile?.[0] ? req.files.thumbnailFile[0].filename : '';

      const newItem = new ShopItem({
        name,
        category,
        description,
        price,
        modelUrl: `/uploads/models/${modelFilename}`,
        thumbnailUrl: thumbFilename ? `/uploads/thumbnails/${thumbFilename}` : '',
        placementType,
        gridSize: { w: gridW, d: gridD },
        growConfig: { growMinutes, harvestCoins }
      });

      await newItem.save();
      res.status(201).json({ message: '成功上架至 CrystalTree 商店！', item: newItem });
    } catch (err) {
      cleanupTempFiles(uploadedPaths);
      console.error('[POST /api/shop/dev/publish 錯誤]:', err);
      res.status(500).json({ message: '上架失敗，請稍後再試' });
    }
  });
});

// 3. [Studio 管理用] 快速編輯已上架商品資料: PUT /api/shop/dev/items/:id
router.put('/dev/items/:id', checkDevKey, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: '無效的商品編號' });
    }

    const { name, category, price, placementType, description, growMinutes, harvestCoins } = req.body;
    const item = await ShopItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: '找不到此商店物件' });

    if (name !== undefined) {
      if (!isNonEmptyString(name, 80)) {
        return res.status(400).json({ message: '商品名稱格式不正確' });
      }
      item.name = name.trim();
    }
    if (category !== undefined) {
      if (typeof category !== 'string' || !ALLOWED_CATEGORIES.has(category)) {
        return res.status(400).json({ message: '無效的商品分類' });
      }
      item.category = category;
    }
    if (price !== undefined) {
      const parsedPrice = Number(price);
      if (!isFiniteNumber(parsedPrice) || parsedPrice < 0) {
        return res.status(400).json({ message: '商品價格必須為有效非負數字' });
      }
      item.price = parsedPrice;
    }
    if (placementType !== undefined) {
      if (typeof placementType !== 'string' || !ALLOWED_PLACEMENTS.has(placementType)) {
        return res.status(400).json({ message: '無效的擺放類型' });
      }
      item.placementType = placementType;
    }
    if (description !== undefined) {
      if (typeof description !== 'string') {
        return res.status(400).json({ message: '商品描述格式不正確' });
      }
      item.description = description.trim().slice(0, 500);
    }
    if (growMinutes !== undefined || harvestCoins !== undefined) {
      const nextGrow = growMinutes !== undefined ? Number(growMinutes) : (item.growConfig?.growMinutes || 10);
      const nextHarvest = harvestCoins !== undefined ? Number(harvestCoins) : (item.growConfig?.harvestCoins || 30);
      if (!isFiniteNumber(nextGrow) || nextGrow <= 0 || !isFiniteNumber(nextHarvest) || nextHarvest < 0) {
        return res.status(400).json({ message: '培育時間與採收點數必須為有效正數' });
      }
      item.growConfig = { growMinutes: nextGrow, harvestCoins: nextHarvest };
    }

    await item.save();
    res.json({ message: `已更新「${item.name}」`, item });
  } catch (err) {
    console.error('[PUT /api/shop/dev/items/:id 錯誤]:', err);
    res.status(500).json({ message: '更新商品失敗' });
  }
});

// 4. [Studio 管理用] 刪除已上架商品並安全清理伺服器檔案: DELETE /api/shop/dev/items/:id
router.delete('/dev/items/:id', checkDevKey, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: '無效的商品編號' });
    }

    const item = await ShopItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: '找不到此商店物件' });

    safeUnlinkUpload(item.modelUrl);
    safeUnlinkUpload(item.thumbnailUrl);

    await ShopItem.findByIdAndDelete(req.params.id);
    res.json({ message: `已刪除「${item.name}」` });
  } catch (err) {
    console.error('[DELETE /api/shop/dev/items/:id 錯誤]:', err);
    res.status(500).json({ message: '刪除商品失敗' });
  }
});

module.exports = router;
