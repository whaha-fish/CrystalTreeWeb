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

const app = express();

// 允許主網站 (5173) 與 3D Studio (5174) 跨來源請求與 PUT/DELETE 方法
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:5174'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-dev-key']
}));

app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB 資料庫連線成功！'))
  .catch((err) => console.error('❌ MongoDB 連線失敗：', err.message));

app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/space', spaceRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/room', roomRoutes);
app.use('/api/shop', shopRoutes);

app.use(express.static(path.join(__dirname, 'client/dist')));
app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'client/dist/index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`伺服器運行中：http://localhost:${PORT}`);
});