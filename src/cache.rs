use std::sync::Arc;
use std::time::Duration;

use redis::aio::{ConnectionManager, ConnectionManagerConfig};
use redis::AsyncCommands;
use serde::de::DeserializeOwned;
use serde::Serialize;
use tokio::sync::RwLock;

use crate::error::AppError;

const RATE_LIMIT_LUA: &str = r#"
local c = redis.call('INCR', KEYS[1])
if c == 1 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return c
"#;

/// Redis-backed public cache (fail-open) and atomic security rate limiter (fail-closed).
/// All keys are namespaced as `phonepro:{env}:cache:...` and `phonepro:{env}:rl:...`.
#[derive(Clone)]
pub struct RedisService {
    conn: Arc<RwLock<Option<ConnectionManager>>>,
    redis_url: String,
    env: String,
    ttl_secs: u64,
}

impl RedisService {
    /// Connects to Redis if reachable. If Redis is down at startup, logs a warning and
    /// initializes with `None` so public cache stays fail-open and rate limiter stays fail-closed.
    pub async fn connect(redis_url: &str, env: impl Into<String>, ttl_secs: u64) -> Self {
        let env = env.into();
        let cfg = ConnectionManagerConfig::new()
            .set_number_of_retries(1)
            .set_connection_timeout(Duration::from_secs(2))
            .set_response_timeout(Duration::from_secs(2));
        let manager = match redis::Client::open(redis_url) {
            Ok(client) => match ConnectionManager::new_with_config(client, cfg).await {
                Ok(mgr) => Some(mgr),
                Err(e) => {
                    tracing::warn!(error = ?e, "Failed to connect to Redis; cache fail-open, rate limiter fail-closed");
                    None
                }
            },
            Err(e) => {
                tracing::warn!(error = ?e, "Invalid Redis URL; cache fail-open, rate limiter fail-closed");
                None
            }
        };

        Self {
            conn: Arc::new(RwLock::new(manager)),
            redis_url: redis_url.to_string(),
            env,
            ttl_secs: ttl_secs.max(1),
        }
    }

    pub fn cache_key(&self, suffix: &str) -> String {
        format!("phonepro:{}:cache:{}", self.env, suffix)
    }

    pub fn rl_key(&self, suffix: &str) -> String {
        format!("phonepro:{}:rl:{}", self.env, suffix)
    }

    async fn get_conn(&self) -> Option<ConnectionManager> {
        {
            let guard = self.conn.read().await;
            if let Some(c) = guard.as_ref() {
                return Some(c.clone());
            }
        }
        // Attempt lazy reconnect if Redis was previously unavailable
        let cfg = ConnectionManagerConfig::new()
            .set_number_of_retries(1)
            .set_connection_timeout(Duration::from_secs(2))
            .set_response_timeout(Duration::from_secs(2));
        let client = redis::Client::open(self.redis_url.as_str()).ok()?;
        let mgr = ConnectionManager::new_with_config(client, cfg).await.ok()?;
        let mut guard = self.conn.write().await;
        *guard = Some(mgr.clone());
        Some(mgr)
    }

    pub async fn ping(&self) -> bool {
        let Some(mut conn) = self.get_conn().await else {
            return false;
        };
        redis::cmd("PING")
            .query_async::<String>(&mut conn)
            .await
            .is_ok()
    }

    /// Fail-open JSON cache read. Returns `None` if Redis is down or key is missing.
    pub async fn get_json<T: DeserializeOwned>(&self, key_suffix: &str) -> Option<T> {
        let Some(mut conn) = self.get_conn().await else {
            tracing::warn!(key = key_suffix, "Redis unavailable on cache read (fail-open)");
            return None;
        };
        let key = self.cache_key(key_suffix);
        match conn.get::<_, Option<String>>(&key).await {
            Ok(Some(raw)) => serde_json::from_str(&raw).ok(),
            Ok(None) => None,
            Err(e) => {
                tracing::warn!(error = ?e, key = key_suffix, "Redis cache read failed (fail-open)");
                None
            }
        }
    }

    /// Fail-open JSON cache write with configured TTL.
    pub async fn set_json<T: Serialize>(&self, key_suffix: &str, value: &T) {
        let Some(mut conn) = self.get_conn().await else {
            return;
        };
        let Ok(raw) = serde_json::to_string(value) else {
            return;
        };
        let key = self.cache_key(key_suffix);
        if let Err(e) = conn.set_ex::<_, _, ()>(&key, raw, self.ttl_secs).await {
            tracing::warn!(error = ?e, key = key_suffix, "Redis cache write failed (fail-open)");
        }
    }

    /// Fail-open cache invalidation by prefix (`SCAN` + `DEL`).
    pub async fn invalidate_prefix(&self, prefix_suffix: &str) {
        let Some(mut conn) = self.get_conn().await else {
            return;
        };
        let pattern = format!("{}*", self.cache_key(prefix_suffix));
        let keys: Vec<String> = match redis::cmd("KEYS").arg(&pattern).query_async(&mut conn).await {
            Ok(k) => k,
            Err(e) => {
                tracing::warn!(error = ?e, pattern = %pattern, "Redis cache invalidation scan failed");
                return;
            }
        };
        if !keys.is_empty() {
            let _: Result<(), _> = conn.del(keys).await;
        }
    }

    /// Fail-closed atomic rate limiter using Redis `INCR` + `EXPIRE`.
    /// Returns `503 Service Unavailable` if Redis is unreachable or fails.
    pub async fn check_and_increment_rate_limit(
        &self,
        key_suffix: &str,
        max_attempts: u32,
        window: Duration,
    ) -> Result<(), AppError> {
        let Some(mut conn) = self.get_conn().await else {
            tracing::error!(key = key_suffix, "Redis unavailable for security rate limit (fail-closed)");
            return Err(AppError::ServiceUnavailable(
                "Rate limiting service temporarily unavailable".to_string(),
            ));
        };

        let key = self.rl_key(key_suffix);
        let ttl_secs = window.as_secs().max(1);
        let count: i64 = redis::Script::new(RATE_LIMIT_LUA)
            .key(&key)
            .arg(ttl_secs)
            .invoke_async(&mut conn)
            .await
            .map_err(|e| {
                tracing::error!(error = ?e, key = key_suffix, "Redis rate limit script failed (fail-closed)");
                AppError::ServiceUnavailable("Rate limiting service temporarily unavailable".to_string())
            })?;

        if count > max_attempts as i64 {
            return Err(AppError::RateLimited);
        }
        Ok(())
    }
}
