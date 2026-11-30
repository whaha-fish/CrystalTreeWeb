require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const authRoutes = require('./routes/auth');
const spaceRoutes = require('./routes/space');
const galleryRoutes = require('./routes/gallery');
const roomRoutes = require('./routes/room');

const app = express();
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB 資料庫連線成功！'))
  .catch((err) => console.error('❌ MongoDB 連線失敗：', err.message));

app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/space', spaceRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/room', roomRoutes);

app.use(express.static(path.join(__dirname, 'client/dist')));
app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'client/dist/index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`伺服器運行中：http://localhost:${PORT}`);
});