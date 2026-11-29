require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const authRoutes = require('./routes/auth');

const app = express();
app.use(express.json());

// 連接 MongoDB 資料庫
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB 資料庫連線成功！'))
  .catch((err) => console.error('❌ MongoDB 連線失敗：', err.message));

// 掛載會員認證 API
app.use('/api/auth', authRoutes);

// 測試 API
app.get('/api/test', (req, res) => {
  res.json({ message: '時光屋後端 API 運作正常！' });
});

// 托管打包後的前端靜態檔案
app.use(express.static(path.join(__dirname, 'client/dist')));
app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'client/dist/index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`伺服器運行中：http://localhost:${PORT}`);
});