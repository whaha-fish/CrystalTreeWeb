const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const router = express.Router();

// 1. 註冊帳號 API: POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // 檢查信箱是否已被註冊
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: '此電子信箱已經註冊過囉！' });
    }

    // 將密碼加密後再存入資料庫
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      username,
      email,
      password: hashedPassword,
      cultivationSlots: [
        { slotIndex: 0 },
        { slotIndex: 1 }
      ]
    });

    await newUser.save();

    // 產生登入憑證 Token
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

// 2. 登入帳號 API: POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: '找不到此帳號，請先註冊！' });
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

module.exports = router;