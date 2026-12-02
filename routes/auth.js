const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');
const { isNonEmptyString, isValidEmail } = require('../utils/security');

const router = express.Router();

/**
 * 統一格式化回傳給前端的使用者公開資料（排除敏感欄位）
 */
function toPublicUser(user) {
  return {
    id: user._id,
    username: user.username,
    email: user.email,
    coins: user.coins,
    roomLevel: user.roomLevel
  };
}

/**
 * 解析 Google OAuth 所需的前端導向與回調網址（優先使用 .env 設定）
 */
function getOAuthUrls(req) {
  const originFromReq = `${req.protocol}://${req.get('host')}`;
  const clientUrl = (process.env.CLIENT_URL || originFromReq).replace(/\/+$/, '');
  const redirectUri = process.env.GOOGLE_CALLBACK_URL || `${originFromReq}/api/auth/google/callback`;
  return { clientUrl, redirectUri };
}

// 1. 一般註冊: POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!isNonEmptyString(username, 40)) {
      return res.status(400).json({ message: '請輸入有效的使用者名稱（1 至 40 字元）' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: '請輸入有效的電子信箱格式' });
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({ message: '密碼長度須介於 6 至 128 字元之間' });
    }

    const cleanUsername = username.trim();
    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ message: '此電子信箱已經註冊過囉！' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      username: cleanUsername,
      email: normalizedEmail,
      password: hashedPassword,
      provider: 'local',
      cultivationSlots: [{ slotIndex: 0 }, { slotIndex: 1 }]
    });

    await newUser.save();

    const token = jwt.sign({ userId: newUser._id.toString() }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      message: '註冊成功！歡迎來到時光屋',
      token,
      user: toPublicUser(newUser)
    });
  } catch (err) {
    console.error('註冊錯誤:', err);
    res.status(500).json({ message: '伺服器發生錯誤，請稍後再試' });
  }
});

// 2. 一般登入: POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!isValidEmail(email) || typeof password !== 'string' || password.length === 0 || password.length > 128) {
      return res.status(400).json({ message: '請輸入有效的電子信箱與密碼' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(400).json({ message: '找不到此帳號，請先註冊！' });
    }

    if (!user.password) {
      return res.status(400).json({ message: '此信箱是使用 Google 登入註冊的，請直接點擊下方 Google 登入！' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: '密碼輸入錯誤！' });
    }

    const token = jwt.sign({ userId: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.json({
      message: '登入成功！',
      token,
      user: toPublicUser(user)
    });
  } catch (err) {
    console.error('登入錯誤:', err);
    res.status(500).json({ message: '伺服器發生錯誤，請稍後再試' });
  }
});

// 3. 導向 Google 授權登入頁: GET /api/auth/google
router.get('/google', (req, res) => {
  const { clientUrl, redirectUri } = getOAuthUrls(req);
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.redirect(`${clientUrl}/?authError=oauth_not_configured`);
  }

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account'
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

// 4. Google 授權完成後的回調處理: GET /api/auth/google/callback
router.get('/google/callback', async (req, res) => {
  const { code } = req.query;
  const { clientUrl, redirectUri } = getOAuthUrls(req);

  if (typeof code !== 'string' || !code.trim()) {
    return res.redirect(`${clientUrl}/?authError=google_cancelled`);
  }
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.redirect(`${clientUrl}/?authError=oauth_not_configured`);
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: code.trim(),
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });
    const tokenData = await tokenRes.json();

    if (!tokenRes.ok || !tokenData.access_token) {
      return res.redirect(`${clientUrl}/?authError=google_token_failed`);
    }

    const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const googleUser = await userRes.json();

    if (!userRes.ok || typeof googleUser.email !== 'string' || !googleUser.email) {
      return res.redirect(`${clientUrl}/?authError=no_email`);
    }

    const normalizedEmail = googleUser.email.trim().toLowerCase();
    let user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      const safeUsername = isNonEmptyString(googleUser.name, 40)
        ? googleUser.name.trim()
        : normalizedEmail.split('@')[0].slice(0, 40);

      user = new User({
        username: safeUsername,
        email: normalizedEmail,
        provider: 'google',
        googleId: String(googleUser.id || ''),
        cultivationSlots: [{ slotIndex: 0 }, { slotIndex: 1 }]
      });
      await user.save();
    } else if (!user.googleId && googleUser.id) {
      user.googleId = String(googleUser.id);
      await user.save();
    }

    const token = jwt.sign({ userId: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.redirect(`${clientUrl}/?token=${encodeURIComponent(token)}`);
  } catch (err) {
    console.error('Google OAuth 錯誤:', err);
    res.redirect(`${clientUrl}/?authError=google_failed`);
  }
});

// 5. 透過 Token 取得目前登入者最新資料: GET /api/auth/me
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    res.json({ user: toPublicUser(user) });
  } catch (err) {
    console.error('取得使用者資料失敗:', err);
    res.status(500).json({ message: '伺服器發生錯誤，請稍後再試' });
  }
});

module.exports = router;
