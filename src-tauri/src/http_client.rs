use std::sync::OnceLock;
use std::time::Duration;

static SHARED_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

pub fn shared_http_client() -> &'static reqwest::Client {
    SHARED_CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(12))
            .pool_idle_timeout(Duration::from_secs(90))
            .user_agent(
                "WinDynamicIsland/0.77.2 (https://github.com/doplacella/win-dynamic-island)",
            )
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}
