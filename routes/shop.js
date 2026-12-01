const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const ShopItem = require('../models/ShopItem');

// 自動建立存放 3D 模型與縮圖的資料夾：CrystalTreeWeb/public/uploads/models 與 thumbnails
const modelDir = path.join(__dirname, '../public/uploads/models');
const thumbDir = path.join(__dirname, '../public/uploads/thumbnails');
fs.mkdirSync(modelDir, { recursive: true });
fs.mkdirSync(thumbDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'modelFile') {
      cb(null, modelDir);
    } else {
      cb(null, thumbDir);
    }
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e6);
    const ext = path.extname(file.originalname) || (file.fieldname === 'modelFile' ? '.glb' : '.png');
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  }
});

const upload = multer({ storage });

// 驗證開發者金鑰中介函式
const checkDevKey = (req, res, next) => {
  const devKey = req.headers['x-dev-key'];
  if (devKey !== 'crystaltree-dev-2026') {
    return res.status(403).json({ message: '開發者驗證金鑰錯誤' });
  }
  next();
};

// 1. [主網站商店與 Studio 管理用] 取得所有上架商品
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.category && req.query.category !== 'all') {
      filter.category = req.query.category;
    }
    const items = await ShopItem.find(filter).sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: '讀取商店商品失敗', error: err.message });
  }
});

// 2. [外部 3D 工具用] 接收 .glb 模型、縮圖與商品數值並寫入資料庫
router.post(
  '/dev/publish',
  upload.fields([
    { name: 'modelFile', maxCount: 1 },
    { name: 'thumbnailFile', maxCount: 1 }
  ]),
  checkDevKey,
  async (req, res) => {
    try {
      if (!req.files || !req.files.modelFile) {
        return res.status(400).json({ message: '缺少 3D 模型檔案 (.glb)' });
      }

      const modelFilename = req.files.modelFile[0].filename;
      const thumbFilename = req.files.thumbnailFile ? req.files.thumbnailFile[0].filename : '';

      const newItem = new ShopItem({
        name: req.body.name || '未命名物件',
        category: req.body.category || 'furniture',
        description: req.body.description || '',
        price: Number(req.body.price) || 50,
        modelUrl: `/uploads/models/${modelFilename}`,
        thumbnailUrl: thumbFilename ? `/uploads/thumbnails/${thumbFilename}` : '',
        placementType: req.body.placementType || 'floor',
        gridSize: {
          w: Number(req.body.gridW) || 1,
          d: Number(req.body.gridD) || 1
        },
        growConfig: {
          growMinutes: Number(req.body.growMinutes) || 10,
          harvestCoins: Number(req.body.harvestCoins) || 30
        }
      });

      await newItem.save();
      res.status(201).json({ message: '成功上架至 CrystalTree 商店！', item: newItem });
    } catch (err) {
      res.status(500).json({ message: '上架失敗', error: err.message });
    }
  }
);

// 3. [Studio 管理用] 快速編輯已上架商品資料: PUT /api/shop/dev/items/:id
router.put('/dev/items/:id', checkDevKey, async (req, res) => {
  try {
    const { name, category, price, placementType, description, growMinutes, harvestCoins } = req.body;
    const item = await ShopItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: '找不到此商店物件' });

    if (name !== undefined) item.name = name.trim() || item.name;
    if (category !== undefined) item.category = category;
    if (price !== undefined) item.price = Math.max(0, Number(price));
    if (placementType !== undefined) item.placementType = placementType;
    if (description !== undefined) item.description = description;
    if (growMinutes !== undefined || harvestCoins !== undefined) {
      item.growConfig = {
        growMinutes: Number(growMinutes) || item.growConfig?.growMinutes || 10,
        harvestCoins: Number(harvestCoins) || item.growConfig?.harvestCoins || 30
      };
    }

    await item.save();
    res.json({ message: `已更新「${item.name}」`, item });
  } catch (err) {
    res.status(500).json({ message: '更新商品失敗', error: err.message });
  }
});

// 4. [Studio 管理用] 刪除已上架商品並清理伺服器檔案: DELETE /api/shop/dev/items/:id
router.delete('/dev/items/:id', checkDevKey, async (req, res) => {
  try {
    const item = await ShopItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: '找不到此商店物件' });

    // 同步刪除硬碟上的 .glb 與縮圖檔案
    const removePublicFile = (relUrl) => {
      if (!relUrl) return;
      const fullPath = path.join(__dirname, '../public', relUrl);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    };
    removePublicFile(item.modelUrl);
    removePublicFile(item.thumbnailUrl);

    await ShopItem.findByIdAndDelete(req.params.id);
    res.json({ message: `已刪除「${item.name}」` });
  } catch (err) {
    res.status(500).json({ message: '刪除商品失敗', error: err.message });
  }
});

module.exports = router;