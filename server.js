require('dotenv').config();
const cors = require('cors');
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');

const authRoutes = require('./routes/auth');
const spaceRoutes = require('./routes/space');
const galleryRoutes = require('./routes/gallery');
const roomRoutes = require('./routes/room');
const shopRoutes = require('./routes/shop');

// 啟動前檢查必要環境變數，避免驗證機制失效
if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
  console.error('❌ 啟動失敗：請確認 .env 已設定 MONGO_URI 與 JWT_SECRET');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1); // 讓 Express 正確辨識 Render 傳來的 HTTPS 協定
app.disable('x-powered-by');

// 基礎 HTTP 安全標頭防護
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// 從 .env 讀取允許的跨來源白名單
const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors((req, callback) => {
  const origin = req.header('Origin');
  const host = req.get('host');
  const selfOrigin = host ? `${req.protocol}://${host}` : '';
  const isSameOrigin = Boolean(origin && selfOrigin && origin === selfOrigin);

  // 允許無 Origin 標頭、同源請求（例如帶 crossorigin 的模組腳本）或白名單來源
  if (!origin || isSameOrigin || allowedOrigins.includes(origin)) {
    return callback(null, {
      origin: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-dev-key']
    });
  }
  return callback(new Error('CORS_NOT_ALLOWED'));
}));

// 限制 JSON 請求體大小，防範過大 payload 攻擊
app.use(express.json({ limit: '1mb' }));

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB 資料庫連線成功！'))
  .catch((err) => console.error('❌ MongoDB 連線失敗：', err.message));

// 靜態上傳目錄（強制關閉目錄索引與避免瀏覽器誤判 MIME）
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads'), {
  dotfiles: 'deny',
  index: false
}));

app.use('/api/auth', authRoutes);
app.use('/api/space', spaceRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/room', roomRoutes);
app.use('/api/shop', shopRoutes);

// 未命中的 API 或上傳靜態檔案直接回傳 404，不走 SPA fallback
app.use('/api', (req, res) => {
  res.status(404).json({ message: '找不到指定的 API 路徑' });
});
app.use('/uploads', (req, res) => {
  res.status(404).json({ message: '找不到指定的資源檔案' });
});

app.use(express.static(path.join(__dirname, 'client/dist')));
app.use('/assets', (req, res) => {
  res.status(404).json({ message: '找不到指定的靜態資源' });
});
app.use('/images', (req, res) => {
  res.status(404).json({ message: '找不到指定的圖片資源' });
});
app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'client/dist/index.html'));
});

// 全域錯誤處理：統一攔截未預期錯誤，絕不將系統堆疊錯誤回傳前端
app.use((err, req, res, next) => {
  if (err?.message === 'CORS_NOT_ALLOWED') {
    return res.status(403).json({ message: '未受允許的跨來源請求' });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ message: '請求資料格式不正確' });
  }
  console.error('伺服器未預期錯誤:', err);
  return res.status(500).json({ message: '伺服器發生錯誤，請稍後再試' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`伺服器運行中，監聽連接埠：${PORT}`);
});
