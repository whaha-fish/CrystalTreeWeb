const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const PUBLIC_ROOT = path.resolve(__dirname, '../public');
const UPLOADS_ROOT = path.resolve(PUBLIC_ROOT, 'uploads');

/**
 * 安全刪除位於 public/uploads 目錄內的檔案，防止路徑遍歷攻擊
 * @param {string} relUrl 儲存在資料庫中的相對路徑（須以 /uploads/ 開頭）
 */
function safeUnlinkUpload(relUrl) {
  if (typeof relUrl !== 'string' || !relUrl.startsWith('/uploads/')) {
    return false;
  }

  const normalizedRel = relUrl.replace(/^\/+/, '');
  const resolvedPath = path.resolve(PUBLIC_ROOT, normalizedRel);

  // 嚴格確認目標檔案位於 UPLOADS_ROOT 目錄內
  if (!resolvedPath.startsWith(UPLOADS_ROOT + path.sep)) {
    return false;
  }

  if (fs.existsSync(resolvedPath)) {
    fs.unlinkSync(resolvedPath);
    return true;
  }
  return false;
}

/**
 * 清理單一或多個 Multer 上傳檔案（用於驗證或寫入資料庫失敗時回收暫存檔）
 * @param {string|string[]} filePaths 檔案絕對路徑或路徑陣列
 */
function cleanupTempFiles(filePaths) {
  const list = Array.isArray(filePaths) ? filePaths : [filePaths];
  list.forEach((filePath) => {
    if (typeof filePath !== 'string' || !filePath) return;
    const resolved = path.resolve(filePath);
    if (resolved.startsWith(UPLOADS_ROOT + path.sep) && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch (cleanupErr) {
        console.error('清理暫存檔案失敗:', cleanupErr.message);
      }
    }
  });
}

/**
 * 驗證是否為合法的 MongoDB ObjectId 字串
 */
function isValidObjectId(id) {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
}

/**
 * 驗證是否為非空字串且長度不超過上限
 */
function isNonEmptyString(val, maxLength = 200) {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return trimmed.length > 0 && trimmed.length <= maxLength;
}

/**
 * 驗證電子信箱格式
 */
function isValidEmail(val) {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return trimmed.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/**
 * 驗證是否為有限數字
 */
function isFiniteNumber(val) {
  return typeof val === 'number' && Number.isFinite(val);
}

module.exports = {
  PUBLIC_ROOT,
  UPLOADS_ROOT,
  safeUnlinkUpload,
  cleanupTempFiles,
  isValidObjectId,
  isNonEmptyString,
  isValidEmail,
  isFiniteNumber
};
