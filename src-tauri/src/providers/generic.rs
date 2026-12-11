use async_trait::async_trait;
use url::Url;

use crate::models::{
    DownloadOptions, MediaItem, ProviderKind, ResolveResponse, ResolvedCollection,
};
use crate::providers::Provider;

pub struct GenericProvider;

#[async_trait]
impl Provider for GenericProvider {
    fn can_handle(&self, _url: &Url) -> bool {
        true
    }

    async fn resolve(&self, url: &Url) -> Result<ResolveResponse, String> {
        let host = url.host_str().unwrap_or("Generic Media").to_string();
        Ok(ResolveResponse::Collection {
            collection: ResolvedCollection {
                id: uuid::Uuid::new_v4().to_string(),
                provider: ProviderKind::Generic,
                is_playlist: false,
                title: format!("Media from {host}"),
                channel_or_author: host,
                total_count: 1,
                total_duration_label: "Unknown".into(),
                url: url.to_string(),
                items: vec![MediaItem {
                    id: uuid::Uuid::new_v4().to_string(),
                    index: 1,
                    title: format!("Download from {}", url.host_str().unwrap_or("URL")),
                    artist: None,
                    duration_sec: 0,
                    duration_label: "--:--".into(),
                    available_qualities: vec!["best".into(), "1080p".into(), "720p".into()],
                    selected_quality: None,
                    estimated_size_mb: 80.0,
                    available: true,
                    unavailable_reason: None,
                    url: url.to_string(),
                    media_kind: "video".into(),
                    has_captions: Some(false),
                }],
            },
        })
    }

    async fn download(
        &self,
        item: &MediaItem,
        opts: &DownloadOptions,
        output_dir: &str,
    ) -> Result<String, String> {
        crate::providers::youtube::YouTubeProvider
            .download(item, opts, output_dir)
            .await
    }
}
