const express = require('express');
const path = require('path');
const app = express();

// 讓後端看得懂前端傳來的 JSON 資料
app.use(express.json());

// 1. 你的後端 API 路由都統一加上 /api 前綴
app.get('/api/test', (req, res) => {
  res.json({ message: '後端連線成功！' });
});

// 2. 未來網站要正式上線時，Vue 執行 npm run build 會產生 client/dist 資料夾
// 這段程式碼會讓 Node.js 自動托管打包後的 Vue 網站
app.use(express.static(path.join(__dirname, 'client/dist')));

app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'client/src/index.html'));
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`伺服器運行中：http://localhost:${PORT}`);
});