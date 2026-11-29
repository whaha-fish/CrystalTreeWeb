const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Artwork = require('../models/Artwork');
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// 確保上傳資料夾存在
const uploadDir = path.join(__dirname, '../public/uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// 設定 Multer 儲存規則與檔名
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `art_${req.userId}_${Date.now()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 }, // 限制單張最大 8MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('僅支援上傳圖片格式檔案！'));
  }
});

// 1. 取得目前使用者的所有畫作: GET /api/gallery
router.get('/', authMiddleware, async (req, res) => {
  try {
    const artworks = await Artwork.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json({ artworks });
  } catch (err) {
    console.error('讀取畫廊失敗:', err);
    res.status(500).json({ message: '讀取畫作資料失敗' });
  }
});

// 2. 上傳新畫作並依完整度發放點數: POST /api/gallery/upload
router.post('/upload', authMiddleware, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: '請選擇要上傳的畫作圖片！' });
    }

    const { title, category, story } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ message: '請填寫作品名稱！' });
    }

    // --- 完整度自動算分邏輯 ---
    let earnedCoins = 30; // 基礎分：上傳圖片 + 填寫名稱 (30點)
    if (category && category.trim()) earnedCoins += 15; // 選擇分類 (+15點)
    const cleanStory = (story || '').trim();
    if (cleanStory.length >= 25) {
      earnedCoins += 35; // 完整創作故事達 25 字以上 (+35點，滿分 80 點)
    } else if (cleanStory.length > 0) {
      earnedCoins += 15; // 簡短描述 (+15點)
    }

    const imageUrl = `/uploads/${req.file.filename}`;

    const newArtwork = new Artwork({
      userId: req.userId,
      title: title.trim(),
      category: category || '原創插畫',
      story: cleanStory,
      imageUrl,
      earnedCoins
    });
    await newArtwork.save();

    // 將獎勵點數加進使用者帳號
    const user = await User.findById(req.userId);
    user.coins += earnedCoins;
    await user.save();

    res.status(201).json({
      message: `作品上傳成功！依據資料完整度獲得 ✦ ${earnedCoins} 點數`,
      artwork: newArtwork,
      coins: user.coins
    });
  } catch (err) {
    console.error('上傳畫作錯誤:', err);
    res.status(500).json({ message: err.message || '上傳失敗，請稍後再試' });
  }
});

// 3. 刪除畫作: DELETE /api/gallery/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const artwork = await Artwork.findOne({ _id: req.params.id, userId: req.userId });
    if (!artwork) return res.status(404).json({ message: '找不到該作品' });

    // 同步刪除實體圖片檔案
    const filePath = path.join(__dirname, '../public', artwork.imageUrl);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await artwork.deleteOne();
    res.json({ message: '作品已從畫廊移除' });
  } catch (err) {
    res.status(500).json({ message: '刪除失敗' });
  }
});

module.exports = router;