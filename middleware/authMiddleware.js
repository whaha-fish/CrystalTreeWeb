const jwt = require('jsonwebtoken');

/**
 * 驗證 JWT Bearer Token 的共用中介函式
 */
module.exports = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: '未授權的操作，請先登入帳號！' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: '未授權的操作，請先登入帳號！' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || typeof decoded.userId !== 'string') {
      return res.status(401).json({ message: '無效的登入憑證！' });
    }
    req.userId = decoded.userId;
    next();
  } catch (err) {
    return res.status(401).json({ message: '登入憑證已過期或無效，請重新登入！' });
  }
};
