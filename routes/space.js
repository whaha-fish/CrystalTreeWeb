const express = require('express');
const User = require('../models/User');
const ShopItem = require('../models/ShopItem');
const authMiddleware = require('../middleware/authMiddleware');
const { isNonEmptyString } = require('../utils/security');

const router = express.Router();

const DEFAULT_SEEDS = {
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
    category: 'mushroom',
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

// 計算下一個培養皿價格（起始 1600，買越多越貴，上限 6000）
function getNextSlotCost(currentSlotCount) {
  if (currentSlotCount >= 5) return null; // 最多 5 個培養槽
  return Math.min(6000, 1600 + (currentSlotCount - 1) * 1500);
}

async function getMergedSeedMap() {
  const map = { ...DEFAULT_SEEDS };
  const dbSeeds = await ShopItem.find({ category: { $in: ['crystal', 'mushroom'] } }).lean();
  dbSeeds.forEach((item) => {
    const id = item._id.toString();
    map[id] = {
      id,
      name: item.name,
      category: item.category,
      cost: item.price || 20,
      reward: item.growConfig?.harvestCoins || 50,
      durationSeconds: (item.growConfig?.growMinutes || 1) * 60,
      color: item.category === 'crystal' ? '#6be39b' : '#6ec4e8',
      modelUrl: item.modelUrl,
      thumbnailUrl: item.thumbnailUrl
    };
  });
  return map;
}

// 1. 取得玩家時光屋狀態與圖鑑: GET /api/space
router.get('/', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) return res.status(404).json({ message: '找不到使用者資料' });

    if (!user.cultivationSlots || user.cultivationSlots.length === 0) {
      user.cultivationSlots = [{ slotIndex: 0 }];
      await user.save();
    }

    const seedMap = await getMergedSeedMap();

    res.json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        coins: user.coins,
        roomLevel: user.roomLevel,
        customObjectQuota: user.customObjectQuota || 0
      },
      slots: user.cultivationSlots,
      nextSlotCost: getNextSlotCost(user.cultivationSlots.length),
      catalog: Object.values(seedMap)
    });
  } catch (err) {
    console.error('讀取時光屋失敗:', err);
    res.status(500).json({ message: '伺服器錯誤，請稍後再試' });
  }
});

// 2. 播種晶核或菌類: POST /api/space/plant
router.post('/plant', authMiddleware, async (req, res) => {
  try {
    const { slotIndex, seedType } = req.body;
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= 5) {
      return res.status(400).json({ message: '無效的培養槽編號' });
    }
    if (!isNonEmptyString(seedType, 100)) {
      return res.status(400).json({ message: '無效的培育品種' });
    }

    const seedMap = await getMergedSeedMap();
    const seed = seedMap[seedType.trim()];
    if (!seed) return res.status(400).json({ message: '無效的培育品種' });

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    const slot = user.cultivationSlots.find((s) => s.slotIndex === slotIndex);
    if (!slot) return res.status(400).json({ message: '找不到指定的培養槽' });
    if (slot.seedType) return res.status(400).json({ message: '這個培養槽已經正在培育中囉！' });

    if (user.coins < seed.cost) {
      return res.status(400).json({ message: `點數不足！需要 ${seed.cost} 點數` });
    }

    // 條件式原子扣款與播種，避免競態條件重複扣款
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: req.userId,
        coins: { $gte: seed.cost },
        cultivationSlots: { $elemMatch: { slotIndex, seedType: null } }
      },
      {
        $inc: { coins: -seed.cost },
        $set: {
          'cultivationSlots.$.seedType': seed.id,
          'cultivationSlots.$.plantedAt': new Date(),
          'cultivationSlots.$.harvestMinutes': seed.durationSeconds / 60
        }
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(400).json({ message: '無法播種，請重新確認培養槽與點數狀態' });
    }

    res.json({
      coins: updatedUser.coins,
      slots: updatedUser.cultivationSlots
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
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= 5) {
      return res.status(400).json({ message: '無效的培養槽編號' });
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    const slot = user.cultivationSlots.find((s) => s.slotIndex === slotIndex);
    if (!slot || !slot.seedType || !slot.plantedAt) {
      return res.status(400).json({ message: '此培養槽目前沒有可採收的作物' });
    }

    const seedMap = await getMergedSeedMap();
    const seed = seedMap[slot.seedType];
    const requiredMs = (seed ? seed.durationSeconds : slot.harvestMinutes * 60) * 1000;
    const elapsedMs = Date.now() - new Date(slot.plantedAt).getTime();

    if (elapsedMs < requiredMs) {
      const remainSec = Math.ceil((requiredMs - elapsedMs) / 1000);
      return res.status(400).json({ message: `尚未完全成熟，還需要 ${remainSec} 秒喔！` });
    }

    const reward = seed ? seed.reward : 50;

    // 原子更新防止連點重複採收領取點數
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: req.userId,
        cultivationSlots: {
          $elemMatch: {
            slotIndex,
            seedType: slot.seedType,
            plantedAt: slot.plantedAt
          }
        }
      },
      {
        $inc: { coins: reward },
        $set: {
          'cultivationSlots.$.seedType': null,
          'cultivationSlots.$.plantedAt': null
        }
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(400).json({ message: '此作物已被採收或狀態已變更' });
    }

    res.json({
      reward,
      coins: updatedUser.coins,
      slots: updatedUser.cultivationSlots
    });
  } catch (err) {
    console.error('採收失敗:', err);
    res.status(500).json({ message: '採收過程發生錯誤' });
  }
});

// 4. 購買額外培養皿: POST /api/space/buy-slot
router.post('/buy-slot', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: '找不到使用者' });

    const currentCount = user.cultivationSlots.length;
    const cost = getNextSlotCost(currentCount);
    if (!cost) {
      return res.status(400).json({ message: '已達到培養皿數量上限（5 個）！' });
    }
    if (user.coins < cost) {
      return res.status(400).json({ message: `點數不足！購買培養皿需要 ✦ ${cost}` });
    }

    // 確保當下 slot 數量未變且點數足夠才扣款並擴充
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: req.userId,
        coins: { $gte: cost },
        [`cultivationSlots.${currentCount}`]: { $exists: false }
      },
      {
        $inc: { coins: -cost },
        $push: { cultivationSlots: { slotIndex: currentCount } }
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(400).json({ message: '無法購買培養皿，請重新整理後再試' });
    }

    res.json({
      coins: updatedUser.coins,
      slots: updatedUser.cultivationSlots,
      nextSlotCost: getNextSlotCost(updatedUser.cultivationSlots.length)
    });
  } catch (err) {
    console.error('購買培養皿失敗:', err);
    res.status(500).json({ message: '購買培養皿失敗' });
  }
});

module.exports = router;
