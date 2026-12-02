use flate2::read::GzDecoder;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::HashMap,
    fs,
    io::Read,
    path::{Path, PathBuf},
    time::Duration,
};
use tar::Archive;

const DEFAULT_REGISTRY_JSON: &str = include_str!("default_registry.json");

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub order: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkinRecord {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub subtitle: String,
    #[serde(default)]
    pub author: String,
    #[serde(default = "default_category")]
    pub category: String,
    #[serde(default = "default_category_name")]
    pub category_name: String,
    #[serde(default = "default_order")]
    pub order: u32,
    #[serde(default = "default_renderer")]
    pub renderer: String,
    #[serde(default)]
    pub version: String,
    #[serde(default)]
    pub frames: Vec<String>,
    #[serde(default)]
    pub asset: Option<String>,
    #[serde(default)]
    pub download_url: Option<String>,
    #[serde(default)]
    pub size: u64,
    #[serde(default)]
    pub sha256: Option<String>,
    #[serde(default)]
    pub theme: Option<Value>,
    #[serde(default)]
    pub food: Option<Value>,
    #[serde(default)]
    pub palette: Value,
    #[serde(default)]
    pub shape: Value,
}

fn default_category() -> String {
    "nailong".into()
}

fn default_category_name() -> String {
    "奶龙家族".into()
}

fn default_order() -> u32 {
    100
}

fn default_renderer() -> String {
    "sprite".into()
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Registry {
    #[serde(default)]
    pub schema_version: u32,
    #[serde(default)]
    pub repo: String,
    #[serde(default)]
    pub tag: String,
    #[serde(default)]
    pub generated_at: String,
    #[serde(default)]
    pub categories: Vec<Category>,
    #[serde(default)]
    pub skins: Vec<SkinRecord>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkinClientInfo {
    pub id: String,
    pub name: String,
    pub subtitle: String,
    pub author: String,
    pub category: String,
    pub category_name: String,
    pub renderer: String,
    pub version: String,
    pub frames: Vec<String>,
    pub installed: bool,
    pub update_available: bool,
    pub remote: bool,
    pub theme: Option<Value>,
    pub food: Option<Value>,
    pub palette: Value,
    pub shape: Value,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LocalSkinFile {
    id: Option<String>,
    name: String,
    #[serde(default)]
    subtitle: String,
    #[serde(default)]
    author: String,
    #[serde(default = "default_category")]
    category: String,
    #[serde(default)]
    category_name: Option<String>,
    #[serde(default = "default_order")]
    order: u32,
    #[serde(default = "default_renderer")]
    renderer: String,
    #[serde(default)]
    theme: Option<Value>,
    #[serde(default)]
    food: Option<Value>,
    #[serde(default)]
    palette: Value,
    #[serde(default)]
    shape: Value,
}

pub fn valid_segment(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 64
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

pub struct SkinStore {
    dir: PathBuf,
    default_registry: Registry,
    registry: Registry,
    local_versions: HashMap<String, String>,
}

impl SkinStore {
    pub fn load(dir: PathBuf) -> Self {
        let _ = fs::create_dir_all(&dir);
        let default_registry: Registry =
            serde_json::from_str(DEFAULT_REGISTRY_JSON).expect("valid embedded default registry");
        let cached = fs::read_to_string(dir.join("registry.json"))
            .ok()
            .and_then(|text| serde_json::from_str::<Registry>(&text).ok());
        let mut store = Self {
            dir,
            registry: cached.unwrap_or_else(|| default_registry.clone()),
            default_registry,
            local_versions: HashMap::new(),
        };
        store.rescan_local();
        store
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    pub fn registry(&self) -> &Registry {
        &self.registry
    }

    pub fn apply_remote_registry(&mut self, remote: Registry) -> Result<(), String> {
        let _ = fs::create_dir_all(&self.dir);
        let bytes = serde_json::to_vec_pretty(&remote).map_err(|e| e.to_string())?;
        fs::write(self.dir.join("registry.json"), bytes).map_err(|e| e.to_string())?;
        self.registry = remote;
        self.rescan_local();
        Ok(())
    }

    pub fn rescan_local(&mut self) {
        self.local_versions.clear();
        let Ok(entries) = fs::read_dir(&self.dir) else {
            return;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            if !valid_segment(name) || !path.join("idle.png").is_file() {
                continue;
            }
            let version = fs::read_to_string(path.join(".version"))
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "local".into());
            self.local_versions.insert(name.to_string(), version);

            // Also auto-discover manually dropped local skins not in the remote registry yet.
            if !self.registry.skins.iter().any(|s| s.id == name)
                && let Ok(text) = fs::read_to_string(path.join("skin.json"))
                && let Ok(meta) = serde_json::from_str::<LocalSkinFile>(&text)
            {
                let id = meta.id.unwrap_or_else(|| name.to_string());
                if valid_segment(&id) {
                    let frames = fs::read_dir(&path)
                        .ok()
                        .into_iter()
                        .flatten()
                        .flatten()
                        .filter_map(|f| {
                            let fname = f.file_name().to_str()?.to_string();
                            fname.strip_suffix(".png").map(ToString::to_string)
                        })
                        .collect();
                    let cat_name = meta.category_name.unwrap_or_else(|| {
                        self.registry
                            .categories
                            .iter()
                            .find(|c| c.id == meta.category)
                            .map(|c| c.name.clone())
                            .unwrap_or_else(|| meta.category.clone())
                    });
                    if !self
                        .registry
                        .categories
                        .iter()
                        .any(|c| c.id == meta.category)
                    {
                        self.registry.categories.push(Category {
                            id: meta.category.clone(),
                            name: cat_name.clone(),
                            order: self.registry.categories.len() as u32 + 10,
                        });
                    }
                    self.registry.skins.push(SkinRecord {
                        id: id.clone(),
                        name: meta.name,
                        subtitle: meta.subtitle,
                        author: meta.author,
                        category: meta.category,
                        category_name: cat_name,
                        order: meta.order,
                        renderer: meta.renderer,
                        version: "local".into(),
                        frames,
                        asset: None,
                        download_url: None,
                        size: 0,
                        sha256: None,
                        theme: meta.theme,
                        food: meta.food,
                        palette: meta.palette,
                        shape: meta.shape,
                    });
                }
            }
        }
    }

    pub fn is_bundled_starter(id: &str) -> bool {
        id == "nailong"
    }

    pub fn is_installed(&self, skin: &SkinRecord) -> bool {
        skin.renderer != "sprite"
            || Self::is_bundled_starter(&skin.id)
            || self.local_versions.contains_key(&skin.id)
    }

    pub fn has_update(&self, skin: &SkinRecord) -> bool {
        if skin.renderer != "sprite" || skin.download_url.is_none() {
            return false;
        }
        if let Some(local) = self.local_versions.get(&skin.id) {
            return !skin.version.is_empty() && local != &skin.version;
        }
        if Self::is_bundled_starter(&skin.id) {
            let embedded_ver = self
                .default_registry
                .skins
                .iter()
                .find(|s| s.id == skin.id)
                .map(|s| s.version.as_str())
                .unwrap_or("");
            return !skin.version.is_empty() && skin.version != embedded_ver;
        }
        false
    }

    pub fn find(&self, id: &str) -> Option<&SkinRecord> {
        self.registry.skins.iter().find(|s| s.id == id)
    }

    pub fn client_skins(&self) -> Vec<SkinClientInfo> {
        self.registry
            .skins
            .iter()
            .map(|skin| {
                let installed = self.is_installed(skin);
                let update_available = self.has_update(skin);
                let remote = self.local_versions.contains_key(&skin.id);
                let version = self
                    .local_versions
                    .get(&skin.id)
                    .cloned()
                    .unwrap_or_else(|| skin.version.clone());
                SkinClientInfo {
                    id: skin.id.clone(),
                    name: skin.name.clone(),
                    subtitle: skin.subtitle.clone(),
                    author: skin.author.clone(),
                    category: skin.category.clone(),
                    category_name: skin.category_name.clone(),
                    renderer: skin.renderer.clone(),
                    version,
                    frames: skin.frames.clone(),
                    installed,
                    update_available,
                    remote,
                    theme: skin.theme.clone(),
                    food: skin.food.clone(),
                    palette: skin.palette.clone(),
                    shape: skin.shape.clone(),
                }
            })
            .collect()
    }

    pub fn read_frame(&self, id: &str, frame: &str) -> Option<Vec<u8>> {
        if !valid_segment(id) || !valid_segment(frame) {
            return None;
        }
        let path = self.dir.join(id).join(format!("{frame}.png"));
        fs::read(path).ok()
    }
}

pub fn fetch_remote_registry(repo: &str) -> Result<Registry, String> {
    let url = format!("https://github.com/{repo}/releases/latest/download/skins-registry.json");
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(10))
        .timeout_read(Duration::from_secs(20))
        .user_agent("desk-pet")
        .build();
    let resp = agent
        .get(&url)
        .call()
        .map_err(|e| format!("拉取远程角色清单失败: {e}"))?;
    let mut body = String::new();
    resp.into_reader()
        .take(4 * 1024 * 1024)
        .read_to_string(&mut body)
        .map_err(|e| format!("读取远程清单失败: {e}"))?;
    serde_json::from_str::<Registry>(&body).map_err(|e| format!("解析远程清单失败: {e}"))
}

pub fn download_and_install_skin(skins_dir: &Path, skin: &SkinRecord) -> Result<(), String> {
    if !valid_segment(&skin.id) {
        return Err("无效的角色 ID".into());
    }
    let url = skin
        .download_url
        .as_deref()
        .ok_or_else(|| format!("角色 {} 没有远程下载地址", skin.name))?;

    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(10))
        .timeout_read(Duration::from_secs(45))
        .user_agent("desk-pet")
        .build();
    let resp = agent
        .get(url)
        .call()
        .map_err(|e| format!("下载 {} 失败: {e}", skin.name))?;

    let mut bytes = Vec::new();
    resp.into_reader()
        .take(32 * 1024 * 1024)
        .read_to_end(&mut bytes)
        .map_err(|e| format!("读取 {} 压缩包失败: {e}", skin.name))?;

    let staging = skins_dir.join(format!(".tmp-{}", skin.id));
    let _ = fs::remove_dir_all(&staging);
    fs::create_dir_all(&staging).map_err(|e| format!("创建临时目录失败: {e}"))?;

    let decoder = GzDecoder::new(&bytes[..]);
    let mut archive = Archive::new(decoder);
    let entries = archive
        .entries()
        .map_err(|e| format!("解压 {} 失败: {e}", skin.name))?;
    for entry in entries {
        let mut entry = entry.map_err(|e| format!("读取归档条目失败: {e}"))?;
        if !entry.header().entry_type().is_file() {
            continue;
        }
        let raw_path = entry
            .path()
            .map_err(|e| format!("无效归档路径: {e}"))?
            .into_owned();
        // Only accept flat safe filenames (`skin.json` or `<frame>.png`).
        let Some(file_name) = raw_path.file_name().and_then(|s| s.to_str()) else {
            continue;
        };
        let allowed =
            file_name == "skin.json" || file_name.strip_suffix(".png").is_some_and(valid_segment);
        if !allowed {
            continue;
        }
        let dest = staging.join(file_name);
        let mut out = fs::File::create(&dest).map_err(|e| format!("写入素材失败: {e}"))?;
        std::io::copy(&mut entry, &mut out).map_err(|e| format!("保存素材失败: {e}"))?;
    }

    if !staging.join("idle.png").is_file() {
        let _ = fs::remove_dir_all(&staging);
        return Err(format!("角色包 {} 缺少 idle.png", skin.name));
    }
    let version = if skin.version.is_empty() {
        "remote"
    } else {
        skin.version.as_str()
    };
    fs::write(staging.join(".version"), version).map_err(|e| format!("写入版本标记失败: {e}"))?;

    let target = skins_dir.join(&skin.id);
    if target.exists() {
        fs::remove_dir_all(&target).map_err(|e| format!("替换旧角色目录失败: {e}"))?;
    }
    fs::rename(&staging, &target).map_err(|e| format!("安装角色失败: {e}"))?;
    Ok(())
}

pub fn open_folder(dir: &Path) {
    let _ = fs::create_dir_all(dir);
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(dir).spawn();
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer").arg(dir).spawn();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_safe_skin_segments() {
        assert!(valid_segment("nailong"));
        assert!(valid_segment("my_pet-01"));
        assert!(!valid_segment(""));
        assert!(!valid_segment("../etc"));
        assert!(!valid_segment("a/b"));
        assert!(!valid_segment("a.png"));
    }

    #[test]
    fn loads_embedded_registry_with_categories_and_starter_installed() {
        let dir = std::env::temp_dir().join(format!("desk-pet-skins-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let store = SkinStore::load(dir.clone());
        assert!(
            store
                .registry()
                .categories
                .iter()
                .any(|c| c.id == "nailong")
        );
        let nailong = store.find("nailong").expect("nailong in registry");
        assert!(store.is_installed(nailong));
        let naiwa = store.find("naiwa").expect("naiwa in registry");
        assert!(!store.is_installed(naiwa));
        assert!(store.registry().skins.len() >= 24);
        let _ = fs::remove_dir_all(&dir);
    }
}
