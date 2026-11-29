const express = require('express');
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// 定義時光屋可培育的晶核與菌類圖鑑 (為了方便你測試，第一種設為 15 秒成熟)
const SEED_CATALOG = {
  star_crystal: {
    id: 'star_crystal',
    name: '星光碎晶核',
    category: 'crystal',
    cost: 20,
    reward: 45,
    durationSeconds: 15,
    color: '#69d28c'
  },
  mint_fungus: {
    id: 'mint_fungus',
    name: '月光發光菌',
    category: 'fungus',
    cost: 40,
    reward: 95,
    durationSeconds: 60,
    color: '#8ab4f8'
  },
  rose_cluster: {
    id: 'rose_cluster',
    name: '緋紅玫瑰晶簇',
    category: 'crystal',
    cost: 80,
    reward: 200,
    durationSeconds: 180,
    color: '#d896b8'
  }
};

// 1. 取得玩家時光屋狀態與圖鑑: GET /api/space
router.get('/', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) return res.status(404).json({ message: '找不到使用者資料' });

    // 確保舊帳號也有預設 2 個培養槽位
    if (!user.cultivationSlots || user.cultivationSlots.length === 0) {
      user.cultivationSlots = [{ slotIndex: 0 }, { slotIndex: 1 }];
      await user.save();
    }

    res.json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        coins: user.coins,
        roomLevel: user.roomLevel
      },
      slots: user.cultivationSlots,
      catalog: Object.values(SEED_CATALOG)
    });
  } catch (err) {
    console.error('讀取時光屋失敗:', err);
    res.status(500).json({ message: '伺服器錯誤' });
  }
});

// 2. 播種晶核或菌類: POST /api/space/plant
router.post('/plant', authMiddleware, async (req, res) => {
  try {
    const { slotIndex, seedType } = req.body;
    const seed = SEED_CATALOG[seedType];
    if (!seed) return res.status(400).json({ message: '無效的培育品種' });

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    const slot = user.cultivationSlots.find((s) => s.slotIndex === slotIndex);
    if (!slot) return res.status(400).json({ message: '找不到指定的培養槽' });
    if (slot.seedType) return res.status(400).json({ message: '這個培養槽已經正在培育中囉！' });

    if (user.coins < seed.cost) {
      return res.status(400).json({ message: `點數不足！需要 ${seed.cost} 點數` });
    }

    // 扣除點數並寫入播種時間
    user.coins -= seed.cost;
    slot.seedType = seed.id;
    slot.plantedAt = new Date();
    slot.harvestMinutes = seed.durationSeconds / 60;

    await user.save();

    res.json({
      message: `已成功播種「${seed.name}」！`,
      coins: user.coins,
      slots: user.cultivationSlots
    });
  } catch (err) {
    console.error('播種失敗:', err);
    res.status(500).json({ message: '播種過程發生錯誤' });
  }
});

// 3. 採收成熟的水晶與菌類: POST /api/space/harvest
router.post('/harvest', authMiddleware, async (req, res) => {
  try {
    const { slotIndex } = req.body;
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    const slot = user.cultivationSlots.find((s) => s.slotIndex === slotIndex);
    if (!slot || !slot.seedType || !slot.plantedAt) {
      return res.status(400).json({ message: '此培養槽目前沒有可採收的作物' });
    }

    const seed = SEED_CATALOG[slot.seedType];
    const requiredMs = (seed ? seed.durationSeconds : slot.harvestMinutes * 60) * 1000;
    const elapsedMs = Date.now() - new Date(slot.plantedAt).getTime();

    if (elapsedMs < requiredMs) {
      const remainSec = Math.ceil((requiredMs - elapsedMs) / 1000);
      return res.status(400).json({ message: `尚未完全成熟，還需要 ${remainSec} 秒喔！` });
    }

    const reward = seed ? seed.reward : 50;
    user.coins += reward;

    // 清空槽位以供下次播種
    slot.seedType = null;
    slot.plantedAt = null;

    await user.save();

    res.json({
      message: `採收成功！獲得 ✦ ${reward} 點數`,
      coins: user.coins,
      slots: user.cultivationSlots
    });
  } catch (err) {
    console.error('採收失敗:', err);
    res.status(500).json({ message: '採收過程發生錯誤' });
  }
});

module.exports = router;