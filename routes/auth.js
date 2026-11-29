const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const router = express.Router();

// 1. 一般註冊: POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: '此電子信箱已經註冊過囉！' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      username,
      email,
      password: hashedPassword,
      provider: 'local',
      cultivationSlots: [{ slotIndex: 0 }, { slotIndex: 1 }]
    });

    await newUser.save();

    const token = jwt.sign({ userId: newUser._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      message: '註冊成功！歡迎來到時光屋',
      token,
      user: {
        id: newUser._id,
        username: newUser.username,
        email: newUser.email,
        coins: newUser.coins,
        roomLevel: newUser.roomLevel
      }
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

    const user = await User.findOne({ email });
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

    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.json({
      message: '登入成功！',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        coins: user.coins,
        roomLevel: user.roomLevel
      }
    });
  } catch (err) {
    console.error('登入錯誤:', err);
    res.status(500).json({ message: '伺服器發生錯誤，請稍後再試' });
  }
});

// 3. 導向 Google 授權登入頁: GET /api/auth/google
router.get('/google', (req, res) => {
  const redirectUri = `http://localhost:${process.env.PORT || 3000}/api/auth/google/callback`;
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
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  const redirectUri = `http://localhost:${process.env.PORT || 3000}/api/auth/google/callback`;

  if (!code) {
    return res.redirect(`${clientUrl}/?authError=google_cancelled`);
  }

  try {
    // 用授權碼換取 Google Access Token
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });
    const tokenData = await tokenRes.json();

    // 取得 Google 使用者基本資料 (Email、名稱、Google ID)
    const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const googleUser = await userRes.json();

    if (!googleUser.email) {
      return res.redirect(`${clientUrl}/?authError=no_email`);
    }

    // 查詢 MongoDB 是否已有此信箱，沒有則自動註冊並贈送 100 點數
    let user = await User.findOne({ email: googleUser.email });
    if (!user) {
      user = new User({
        username: googleUser.name || googleUser.email.split('@')[0],
        email: googleUser.email,
        provider: 'google',
        googleId: googleUser.id,
        cultivationSlots: [{ slotIndex: 0 }, { slotIndex: 1 }]
      });
      await user.save();
    } else if (!user.googleId) {
      user.googleId = googleUser.id;
      await user.save();
    }

    // 簽發我們自己的網站 JWT Token 並導回前端首頁
    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.redirect(`${clientUrl}/?token=${token}`);
  } catch (err) {
    console.error('Google OAuth 錯誤:', err);
    res.redirect(`${clientUrl}/?authError=google_failed`);
  }
});

// 5. 透過 Token 取得目前登入者最新資料: GET /api/auth/me
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ message: '未提供登入憑證' });

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('-password');
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    res.json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        coins: user.coins,
        roomLevel: user.roomLevel
      }
    });
  } catch (err) {
    res.status(401).json({ message: '登入憑證已過期或無效' });
  }
});

module.exports = router;