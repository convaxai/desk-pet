use crate::platform::Privacy;
use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    Idle,
    NeedsPermission,
    Unavailable,
    Active,
    Covered,
    Secure,
    PrivacyUnknown,
    Paused,
    Practice,
}

impl Mode {
    pub fn before_input(paused: bool, covered: bool, privacy: Privacy, wants_input: bool) -> Self {
        if paused {
            return Self::Paused;
        }
        if covered {
            return Self::Covered;
        }
        match privacy {
            Privacy::Secure => Self::Secure,
            Privacy::Unknown => Self::PrivacyUnknown,
            Privacy::Clear if wants_input => Self::Active,
            Privacy::Clear => Self::Idle,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Idle => "输入互动已关闭",
            Self::NeedsPermission => "等待「输入监控」授权",
            Self::Unavailable => "监听暂不可用，可重新检查授权",
            Self::Active => "只读输入互动中",
            Self::Covered => "手动捂眼中",
            Self::Secure => "系统安全输入中 · 已捂眼",
            Self::PrivacyUnknown => "系统隐私信号不可用 · 已捂眼",
            Self::Paused => "桌宠已暂停",
            Self::Practice => "键位演示 · 桌面互动已暂停",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn privacy_and_pause_win_even_when_interaction_is_enabled() {
        for wants_input in [false, true] {
            assert_eq!(
                Mode::before_input(true, true, Privacy::Secure, wants_input),
                Mode::Paused
            );
            assert_eq!(
                Mode::before_input(false, true, Privacy::Clear, wants_input),
                Mode::Covered
            );
            assert_eq!(
                Mode::before_input(false, false, Privacy::Secure, wants_input),
                Mode::Secure
            );
            assert_eq!(
                Mode::before_input(false, false, Privacy::Unknown, wants_input),
                Mode::PrivacyUnknown
            );
        }
    }

    #[test]
    fn clear_system_still_requires_local_opt_in() {
        assert_eq!(
            Mode::before_input(false, false, Privacy::Clear, false),
            Mode::Idle
        );
        assert_eq!(
            Mode::before_input(false, false, Privacy::Clear, true),
            Mode::Active
        );
    }
}
