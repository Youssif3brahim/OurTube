pub mod generic;
pub mod spotify;
pub mod youtube;

use async_trait::async_trait;
use url::Url;

use crate::models::{DownloadOptions, MediaItem, ResolveResponse};

#[async_trait]
pub trait Provider: Send + Sync {
    fn can_handle(&self, url: &Url) -> bool;
    async fn resolve(&self, url: &Url) -> Result<ResolveResponse, String>;
    async fn download(
        &self,
        item: &MediaItem,
        opts: &DownloadOptions,
        output_dir: &str,
    ) -> Result<String, String>;
}

pub struct ProviderRegistry {
    providers: Vec<Box<dyn Provider>>,
}

impl ProviderRegistry {
    pub fn new() -> Self {
        Self {
            providers: vec![
                Box::new(youtube::YouTubeProvider),
                Box::new(spotify::SpotifyProvider),
                Box::new(generic::GenericProvider),
            ],
        }
    }

    pub fn select(&self, url: &Url) -> &dyn Provider {
        for provider in &self.providers {
            if provider.can_handle(url) {
                return provider.as_ref();
            }
        }
        self.providers.last().unwrap().as_ref()
    }
}
