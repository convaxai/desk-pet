use serde::Serialize;

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FoodCatalogItem {
    pub id: &'static str,
    pub emoji: &'static str,
    pub name: &'static str,
    pub hunger: f32,
    pub price: u32,
    pub desc: &'static str,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OutfitCatalogItem {
    pub id: &'static str,
    pub emoji: &'static str,
    pub name: &'static str,
    pub slot: &'static str,
    pub price: u32,
    pub desc: &'static str,
}

pub const HOTBAR_SLOTS: usize = 4;

pub const FOOD_CATALOG: &[FoodCatalogItem] = &[
    FoodCatalogItem {
        id: "watermelon",
        emoji: "🍉",
        name: "冰镇西瓜",
        hunger: 15.0,
        price: 80,
        desc: "清甜解暑，日常轻量零食",
    },
    FoodCatalogItem {
        id: "fish",
        emoji: "🐟",
        name: "香酥小鱼干",
        hunger: 18.0,
        price: 110,
        desc: "嘎嘣脆，猫系/企鹅系最爱",
    },
    FoodCatalogItem {
        id: "milk_tea",
        emoji: "🧋",
        name: "珍珠奶茶",
        hunger: 18.0,
        price: 130,
        desc: "快乐续命水，吨吨吨~",
    },
    FoodCatalogItem {
        id: "cake",
        emoji: "🍰",
        name: "草莓蛋糕",
        hunger: 22.0,
        price: 160,
        desc: "松软奶油，心情值拉满",
    },
    FoodCatalogItem {
        id: "chicken",
        emoji: "🍗",
        name: "豪华炸鸡腿",
        hunger: 28.0,
        price: 200,
        desc: "金黄酥脆，奶龙家族招牌主食",
    },
    FoodCatalogItem {
        id: "bento",
        emoji: "🍱",
        name: "满汉全席便当",
        hunger: 45.0,
        price: 360,
        desc: "一顿管饱的超豪华大餐",
    },
];

pub const OUTFIT_CATALOG: &[OutfitCatalogItem] = &[
    OutfitCatalogItem {
        id: "bow",
        emoji: "🎀",
        name: "红色蝴蝶结",
        slot: "collar",
        price: 600,
        desc: "系在胸前的可爱红丝带蝴蝶结",
    },
    OutfitCatalogItem {
        id: "shades",
        emoji: "🕶️",
        name: "潮流墨镜",
        slot: "eyewear",
        price: 1200,
        desc: "戴上瞬间气场拉满",
    },
    OutfitCatalogItem {
        id: "scarf",
        emoji: "🧣",
        name: "暖绒红围巾",
        slot: "collar",
        price: 1500,
        desc: "温暖毛绒围巾，秋冬氛围感",
    },
    OutfitCatalogItem {
        id: "tophat",
        emoji: "🎩",
        name: "绅士小礼帽",
        slot: "headwear",
        price: 2400,
        desc: "带金丝帽带的优雅小礼帽",
    },
    OutfitCatalogItem {
        id: "headset",
        emoji: "🎧",
        name: "赛博电竞耳麦",
        slot: "headwear",
        price: 3200,
        desc: "霓虹发光头戴式电竞耳机",
    },
    OutfitCatalogItem {
        id: "crown",
        emoji: "👑",
        name: "黄金小皇冠",
        slot: "headwear",
        price: 4800,
        desc: "镶嵌红宝石的闪耀皇冠",
    },
    OutfitCatalogItem {
        id: "halo",
        emoji: "😇",
        name: "圣洁光环",
        slot: "aura",
        price: 6500,
        desc: "头顶微微浮动的金色天使光环",
    },
    OutfitCatalogItem {
        id: "stars",
        emoji: "✨",
        name: "星辰环绕",
        slot: "aura",
        price: 9800,
        desc: "周身环绕闪烁的星光特效",
    },
];

pub fn find_food(id: &str) -> Option<&'static FoodCatalogItem> {
    FOOD_CATALOG.iter().find(|f| f.id == id)
}

pub fn find_outfit(id: &str) -> Option<&'static OutfitCatalogItem> {
    OUTFIT_CATALOG.iter().find(|o| o.id == id)
}

/// Combo multiplier curve tuned for normal daily typing (3k-8k keys/day):
/// - 1..9   -> 1.0x
/// - 10..24 -> 1.5x
/// - 25..49 -> 2.0x
/// - 50+    -> 3.0x
pub fn combo_multiplier(combo: u32) -> f32 {
    if combo >= 50 {
        3.0
    } else if combo >= 25 {
        2.0
    } else if combo >= 10 {
        1.5
    } else {
        1.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn combo_multiplier_scales_smoothly() {
        assert_eq!(combo_multiplier(1), 1.0);
        assert_eq!(combo_multiplier(9), 1.0);
        assert_eq!(combo_multiplier(10), 1.5);
        assert_eq!(combo_multiplier(24), 1.5);
        assert_eq!(combo_multiplier(25), 2.0);
        assert_eq!(combo_multiplier(49), 2.0);
        assert_eq!(combo_multiplier(50), 3.0);
        assert_eq!(combo_multiplier(120), 3.0);
    }

    #[test]
    fn catalogs_have_unique_ids_and_nonzero_prices() {
        let mut ids = std::collections::HashSet::new();
        for f in FOOD_CATALOG {
            assert!(ids.insert(f.id), "duplicate food {}", f.id);
            assert!(f.price > 0 && f.hunger > 0.0);
        }
        let mut oids = std::collections::HashSet::new();
        for o in OUTFIT_CATALOG {
            assert!(oids.insert(o.id), "duplicate outfit {}", o.id);
            assert!(o.price > 0);
        }
    }
}
