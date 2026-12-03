pub const RATION_ID: &str = "chicken";
pub const RATION_EMOJI: &str = "🍗";
pub const RATION_NAME: &str = "口粮";
pub const RATION_HUNGER: f32 = 28.0;
pub const KEYS_PER_RATION: u32 = 45;
pub const MAX_RATIONS: u32 = 99;
pub const AUTO_FEED_THRESHOLD: f32 = 65.0;
pub const STARVING_THRESHOLD: f32 = 35.0;
pub const PECKISH_THRESHOLD: f32 = 55.0;

pub fn hunger_status_label(hunger: f32) -> &'static str {
    if hunger < STARVING_THRESHOLD {
        "饿扁啦 · 敲字或喂口粮恢复"
    } else if hunger < PECKISH_THRESHOLD {
        "有点小饿"
    } else {
        "元气满满"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hunger_labels_cover_all_bands() {
        assert!(hunger_status_label(10.0).contains("饿扁"));
        assert!(hunger_status_label(45.0).contains("小饿"));
        assert!(hunger_status_label(85.0).contains("元气"));
    }
}
