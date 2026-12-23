use crate::events::Bridge;
use anyhow::{Context, Result};
use hlp_core::{settings::Settings, types::*};
use hlp_pipeline::{store, AsrClient, Session, SessionHandle, SharedEngines};
use parking_lot::Mutex as SyncMutex;
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{Arc, LazyLock},
};
use tauri::AppHandle;
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;

static INTERFACE_LANGUAGES: LazyLock<HashMap<String, String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../interface-languages.json")).expect("interface languages")
});

fn supports_interface_language(code: &str) -> bool {
    code == "system" || INTERFACE_LANGUAGES.contains_key(code)
}

fn migrate_settings(mut settings: Settings) -> Settings {
    // A retired catalog must not invalidate unrelated playback and subtitle preferences.
    if !supports_interface_language(&settings.ui_language) {
        settings.ui_language = "system".into();
    }
    if matches!(settings.accent_theme.as_str(), "ocean-blue" | "indigo-blue") {
        settings.accent_theme = "neon-blue".into();
    }
    settings
}

pub struct OpenFile {
    pub path: PathBuf,
    pub session: SessionHandle,
    pub events: Arc<Bridge>,
}
pub struct Player {
    pub settings: Settings,
    pub caps: Caps,
    pub engines: SharedEngines,
    pub active: Option<OpenFile>,
    pub ready: bool,
    pub pending: Vec<PathBuf>,
    #[cfg(target_os = "macos")]
    pub pending_menu: Option<String>,
}
impl Player {
    pub async fn open(
        &mut self,
        app: &AppHandle,
        path: PathBuf,
        url: Option<String>,
    ) -> Result<()> {
        // A renamed or duplicated file shares the same exclusive subtitle cache.
        // Otherwise keep the current session alive until its replacement opens.
        if let Some(current) = &self.active {
            let candidate = path.clone();
            let fingerprint =
                tokio::task::spawn_blocking(move || hlp_core::fingerprint::fingerprint(&candidate))
                    .await??;
            if current.session.fingerprint == fingerprint {
                self.close().await;
            }
        }
        let events = Arc::new(Bridge {
            app: app.clone(),
            source_path: path.clone(),
            language: Default::default(),
        });
        let session = Session::open_for_playback(
            path.clone(),
            self.settings.clone(),
            self.caps.clone(),
            events.clone(),
            self.engines.clone(),
        )
        .await?;
        if let Some(url) = url {
            if let Err(error) = session.set_source_url(url).await {
                let _ = session.shutdown().await;
                return Err(error);
            }
        }
        self.close().await;
        self.active = Some(OpenFile {
            path,
            session,
            events,
        });
        Ok(())
    }
    async fn close(&mut self) {
        if let Some(previous) = self.active.take() {
            if let Err(error) = previous.session.shutdown().await {
                tracing::warn!(%error, "Closing previous movie");
            }
        }
    }
    pub fn file(&self) -> Result<&OpenFile> {
        self.active.as_ref().context("Open a media file first")
    }
    pub async fn apply(&mut self, settings: Settings) -> Result<()> {
        validate(&settings)?;
        if let Some(file) = &self.active {
            file.session
                .send(SessionCommand::UpdateSettings(settings.clone()))
                .await?;
        } else if settings.asr_model != self.settings.asr_model {
            let mut client = self.engines.asr.lock().await;
            client.shutdown().await;
            *client = AsrClient::new(hlp_models::asr_model_dir(&settings.asr_model));
        }
        self.settings = settings;
        store::write_json(&store::data_root().join("settings.json"), &self.settings)
    }
}
fn validate(s: &Settings) -> Result<()> {
    use hlp_core::lang::lookup;
    anyhow::ensure!(
        matches!(
            s.accent_theme.as_str(),
            "neon-blue" | "neon-orange" | "neon-pink" | "neon-green" | "system"
        ),
        "Unknown accent theme"
    );
    anyhow::ensure!(
        matches!(s.source_language.as_str(), "auto" | "auto-per-line")
            || lookup(&s.source_language).is_some_and(|l| l.qwen3_asr_name.is_some()),
        "Unsupported spoken language"
    );
    anyhow::ensure!(
        s.target_language == "none" || lookup(&s.target_language).is_some_and(|l| l.hy_mt2_target),
        "Unsupported translation target"
    );
    anyhow::ensure!(
        if cfg!(windows) {
            s.asr_model == "sherpa-qwen3-asr-0.6b"
        } else {
            matches!(s.asr_model.as_str(), "qwen3-asr-1.7b" | "qwen3-asr-0.6b")
        },
        "Unsupported recognition model"
    );
    anyhow::ensure!(
        matches!(
            s.subtitle_mode.as_str(),
            "original" | "translation" | "both" | "off"
        ),
        "Invalid display preference"
    );
    anyhow::ensure!(
        supports_interface_language(&s.ui_language),
        "Unsupported interface language"
    );
    anyhow::ensure!(
        (0.6..=2.).contains(&s.subtitle_scale)
            && (0.0..=0.8).contains(&s.subtitle_background)
            && (0.0..=0.4).contains(&s.subtitle_bottom_offset),
        "Invalid subtitle size or position"
    );
    anyhow::ensure!(
        s.lookahead_seconds > 0 && s.lookahead_seconds <= 86400 && s.cache_limit_gb > 0,
        "Invalid processing limit"
    );
    Ok(())
}
#[derive(Default)]
pub struct Activity(SyncMutex<Option<CancellationToken>>);
pub struct Job<'a> {
    activity: &'a Activity,
    pub cancel: CancellationToken,
}
impl Activity {
    pub fn begin(&self) -> Result<Job<'_>> {
        let mut job = self.0.lock();
        anyhow::ensure!(job.is_none(), "An operation is already in progress");
        let cancel = CancellationToken::new();
        *job = Some(cancel.clone());
        Ok(Job {
            activity: self,
            cancel,
        })
    }
    pub fn cancel(&self) {
        if let Some(token) = self.0.lock().as_ref() {
            token.cancel();
        }
    }
}
impl Drop for Job<'_> {
    fn drop(&mut self) {
        self.activity.0.lock().take();
    }
}
pub struct Desktop {
    pub player: Arc<Mutex<Player>>,
    pub url: Activity,
    pub setup: Activity,
    pub preview: SyncMutex<Option<(String, UrlInfo)>>,
}
impl Desktop {
    pub async fn shutdown(&self) {
        self.setup.cancel();
        self.url.cancel();
        let mut player = self.player.lock().await;
        player.close().await;
        player.engines.shutdown().await;
    }

    #[cfg(target_os = "macos")]
    pub fn window_closed(&self) {
        self.url.cancel();
        self.preview.lock().take();
        // Serialize closing behind any in-flight open and ahead of a Finder
        // reopen of the same file, which needs the previous session's cache lock.
        let mut player = tauri::async_runtime::block_on(self.player.clone().lock_owned());
        player.ready = false;
        player.pending.clear();
        player.pending_menu = None;
        tauri::async_runtime::spawn(async move { player.close().await });
    }

    pub async fn new() -> Result<Self> {
        let root = store::data_root();
        let settings: Settings = store::read(&root.join("settings.json"))
            .map(migrate_settings)
            .filter(|s| validate(s).is_ok())
            .unwrap_or_default();
        let engines = SharedEngines::new(&settings).await?;
        let pending = std::env::args_os()
            .skip(1)
            .map(PathBuf::from)
            .filter(|p| p.is_file())
            .collect();
        Ok(Self {
            player: Arc::new(Mutex::new(Player {
                settings,
                caps: Caps::new(),
                engines,
                active: None,
                pending,
                ready: false,
                #[cfg(target_os = "macos")]
                pending_menu: None,
            })),
            url: Default::default(),
            setup: Default::default(),
            preview: Default::default(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::{migrate_settings, validate, INTERFACE_LANGUAGES};
    use hlp_core::settings::Settings;

    #[test]
    fn preview_blues_migrate_without_changing_other_preferences() {
        for theme in ["ocean-blue", "indigo-blue"] {
            let settings = Settings {
                accent_theme: theme.into(),
                ui_language: "zh".into(),
                subtitle_scale: 1.4,
                ..Settings::default()
            };
            assert!(validate(&settings).is_err());
            let migrated = migrate_settings(settings);
            assert!(validate(&migrated).is_ok());
            assert_eq!(migrated.accent_theme, "neon-blue");
            assert_eq!(migrated.ui_language, "zh");
            assert_eq!(migrated.subtitle_scale, 1.4);
        }
    }

    #[test]
    fn interface_languages_are_independent_of_subtitle_languages() {
        let mut settings = Settings::default();
        for code in std::iter::once("system").chain(INTERFACE_LANGUAGES.keys().map(String::as_str))
        {
            settings.ui_language = code.into();
            assert!(validate(&settings).is_ok(), "{code}");
            assert_eq!(migrate_settings(settings.clone()).ui_language, code);
        }
        for code in ["yue", "pt", "pl", "unrecognized"] {
            settings.ui_language = code.into();
            assert!(validate(&settings).is_err(), "{code}");
        }
    }

    #[test]
    fn retired_interface_language_preserves_other_preferences() {
        let settings = migrate_settings(Settings {
            ui_language: "yue".into(),
            accent_theme: "neon-pink".into(),
            source_language: "ja".into(),
            target_language: "fr".into(),
            ..Settings::default()
        });
        assert!(validate(&settings).is_ok());
        assert_eq!(settings.ui_language, "system");
        assert_eq!(settings.accent_theme, "neon-pink");
        assert_eq!(settings.source_language, "ja");
        assert_eq!(settings.target_language, "fr");
    }
}
