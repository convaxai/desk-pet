pub const RATION_ID: &str = "chicken";
pub const RATION_EMOJI: &str = "🍗";
pub const RATION_NAME: &str = "口粮";
pub const KEYS_PER_RATION: u32 = 60;
pub const MAX_RATIONS: u32 = 99;
/// Auto-feed keeps the pet healthy in the normal range and NEVER pushes it into `fat`.
pub const AUTO_FEED_THRESHOLD: f32 = 52.0;
pub const THIN_THRESHOLD: f32 = 30.0;
pub const FAT_THRESHOLD: f32 = 88.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BodyShape {
    Thin,
    Normal,
    Fat,
}

pub fn body_shape(fullness: f32) -> BodyShape {
    if fullness < THIN_THRESHOLD {
        BodyShape::Thin
    } else if fullness >= FAT_THRESHOLD {
        BodyShape::Fat
    } else {
        BodyShape::Normal
    }
}

/// Diminishing returns above normal fullness so getting fat requires sustained intentional feeding,
/// never just a brief burst of typing.
pub fn ration_fullness_gain(current: f32) -> f32 {
    if current < 65.0 {
        18.0
    } else if current < 80.0 {
        6.0
    } else {
        2.5
    }
}

pub fn hunger_status_label(fullness: f32) -> &'static str {
    match body_shape(fullness) {
        BodyShape::Thin => "饿瘦啦 · 敲字或喂口粮恢复",
        BodyShape::Normal => "正常体型 · 元气满满",
        BodyShape::Fat => "吃成小胖墩 · 圆滚滚",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn body_shape_and_diminishing_returns_work() {
        assert_eq!(body_shape(15.0), BodyShape::Thin);
        assert_eq!(body_shape(52.0), BodyShape::Normal);
        assert_eq!(body_shape(87.9), BodyShape::Normal);
        assert_eq!(body_shape(88.0), BodyShape::Fat);
        assert!(ration_fullness_gain(20.0) > ration_fullness_gain(70.0));
        assert!(ration_fullness_gain(70.0) > ration_fullness_gain(85.0));
        assert!(hunger_status_label(10.0).contains("饿瘦"));
        assert!(hunger_status_label(50.0).contains("正常"));
        assert!(hunger_status_label(92.0).contains("小胖墩"));
    }
}
