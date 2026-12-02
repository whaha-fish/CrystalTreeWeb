const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Artwork = require('../models/Artwork');
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');
const {
  safeUnlinkUpload,
  cleanupTempFiles,
  isValidObjectId,
  isNonEmptyString
} = require('../utils/security');

const router = express.Router();

const uploadDir = path.join(__dirname, '../public/uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// 僅允許點陣圖格式（刻意排除 SVG，防止上傳惡意腳本觸發 XSS）
const ALLOWED_IMAGE_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
};
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const ALLOWED_CATEGORIES = new Set(['原創插畫', '奇幻場景', '角色設定', '日常速寫']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = ALLOWED_IMAGE_MIME[file.mimetype] || '.png';
    const randomPart = crypto.randomBytes(4).toString('hex');
    cb(null, `art_${req.userId}_${Date.now()}_${randomPart}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 單張最大 10MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_IMAGE_MIME[file.mimetype] && ALLOWED_IMAGE_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('INVALID_IMAGE_FORMAT'));
    }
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

// 2. 上傳新畫作（10MB 限制 + SHA-256 禁止重複圖片）: POST /api/gallery/upload
router.post('/upload', authMiddleware, (req, res) => {
  upload.single('image')(req, res, async (uploadErr) => {
    if (uploadErr) {
      if (uploadErr.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: '圖片檔案超過 10MB 上限，請壓縮後再上傳！' });
      }
      if (uploadErr.message === 'INVALID_IMAGE_FORMAT') {
        return res.status(400).json({ message: '僅支援上傳 JPG、PNG、WebP 或 GIF 格式的圖片！' });
      }
      return res.status(400).json({ message: '圖片上傳格式錯誤' });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ message: '請選擇要上傳的畫作圖片！' });
      }

      const { title, category, story } = req.body;
      if (!isNonEmptyString(title, 80)) {
        cleanupTempFiles(req.file.path);
        return res.status(400).json({ message: '請填寫 1 至 80 字元的作品名稱！' });
      }
      if (story !== undefined && typeof story !== 'string') {
        cleanupTempFiles(req.file.path);
        return res.status(400).json({ message: '創作故事格式不正確' });
      }
      const cleanStory = (story || '').trim();
      if (cleanStory.length > 2000) {
        cleanupTempFiles(req.file.path);
        return res.status(400).json({ message: '創作故事不可超過 2000 字元' });
      }

      const cleanCategory =
        typeof category === 'string' && ALLOWED_CATEGORIES.has(category.trim())
          ? category.trim()
          : '原創插畫';

      // 計算圖片 SHA-256 雜湊值檢查是否重複上傳
      const fileBuffer = fs.readFileSync(req.file.path);
      const imageHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

      const duplicateArt = await Artwork.findOne({ userId: req.userId, imageHash });
      if (duplicateArt) {
        cleanupTempFiles(req.file.path);
        return res.status(400).json({
          message: `⚠️ 你已經上傳過相同的圖片囉（作品：「${duplicateArt.title}」），請勿重複上傳！`
        });
      }

      let earnedCoins = 30;
      if (cleanCategory) earnedCoins += 15;
      if (cleanStory.length >= 25) {
        earnedCoins += 35;
      } else if (cleanStory.length > 0) {
        earnedCoins += 15;
      }

      const imageUrl = `/uploads/${req.file.filename}`;

      const newArtwork = new Artwork({
        userId: req.userId,
        title: title.trim(),
        category: cleanCategory,
        story: cleanStory,
        imageUrl,
        imageHash,
        earnedCoins
      });
      await newArtwork.save();

      const updatedUser = await User.findByIdAndUpdate(
        req.userId,
        { $inc: { coins: earnedCoins } },
        { new: true }
      );
      if (!updatedUser) {
        await newArtwork.deleteOne();
        cleanupTempFiles(req.file.path);
        return res.status(404).json({ message: '找不到使用者' });
      }

      res.status(201).json({
        artwork: newArtwork,
        coins: updatedUser.coins
      });
    } catch (err) {
      cleanupTempFiles(req.file?.path);
      console.error('上傳畫作錯誤:', err);
      res.status(500).json({ message: '上傳失敗，請稍後再試' });
    }
  });
});

// 3. 刪除畫作: DELETE /api/gallery/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: '無效的作品編號' });
    }

    const artwork = await Artwork.findOne({ _id: req.params.id, userId: req.userId });
    if (!artwork) return res.status(404).json({ message: '找不到該作品' });

    safeUnlinkUpload(artwork.imageUrl);
    await artwork.deleteOne();

    res.json({ deletedId: req.params.id });
  } catch (err) {
    console.error('刪除畫作失敗:', err);
    res.status(500).json({ message: '刪除失敗，請稍後再試' });
  }
});

module.exports = router;
