# CrystalTreeWeb

時光屋首頁前端 Demo，使用 Node.js + Express + Bootstrap 5。

## 啟動方式

```bash
npm install
npm start
```

瀏覽器開啟 `http://localhost:3000`。

## 專案結構

```text
CrystalTreeWeb/
├─ package.json
├─ server.js
├─ README.md
└─ public/
   ├─ index.html
   ├─ space.html
   ├─ css/style.css
   └─ js/main.js
```

## 本次首頁調整

- 增加 Hero、About、Functions、Footer 區塊間距與留白。
- 放大 Hero、About 與 Functions 的主視覺比例。
- Start Your Journey 改為前往獨立的 `/space.html` 頁面；目前是待開發佔位頁。
- Hero 輪播支援滑鼠拖曳、觸控滑動、點點切換與時間軸自動切換，並加入 3D 平行滑動效果。
- About / Functions 標題先以大字呈現，隨捲動縮小，再顯示內容。
- 移除 A PLACE TO KEEP 與 EXPLORE YOUR WORLD 裝飾文字。
- Functions 改為逐項捲動呈現，右側主視覺固定並依目前項目切換。

## 尚未完成

- MongoDB、真正的會員註冊登入與密碼雜湊
- 私人作品上傳與權限管理
- 點數、培養與採收系統
- Three.js 3D 房間與家具擺設
- 正式圖片、Logo、社群連結

登入與註冊目前只有前端示意，不會建立帳號或儲存密碼。Bootstrap 與 Google Fonts 使用 CDN，瀏覽器需要網路連線。
