use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;

struct CacheEntry {
    value: Arc<dyn std::any::Any + Send + Sync>,
    expires_at: Instant,
}

/// Bounded in-memory TTL cache for frequently read, rarely mutated taxonomy and settings data.
#[derive(Clone)]
pub struct TtlCache {
    inner: Arc<RwLock<HashMap<String, CacheEntry>>>,
    ttl: Duration,
    max_entries: usize,
}

impl TtlCache {
    pub fn new(ttl_secs: u64, max_entries: usize) -> Self {
        Self {
            inner: Arc::new(RwLock::new(HashMap::new())),
            ttl: Duration::from_secs(ttl_secs.max(1)),
            max_entries: max_entries.max(1),
        }
    }

    pub async fn get<T: Send + Sync + 'static>(&self, key: &str) -> Option<Arc<T>> {
        let now = Instant::now();
        {
            let map = self.inner.read().await;
            if let Some(entry) = map.get(key) {
                if entry.expires_at > now {
                    return Arc::clone(&entry.value).downcast::<T>().ok();
                }
            } else {
                return None;
            }
        }
        // Expired entry: clean up lazily
        let mut map = self.inner.write().await;
        if let Some(entry) = map.get(key) {
            if entry.expires_at <= now {
                map.remove(key);
            }
        }
        None
    }

    pub async fn set<T: Send + Sync + 'static>(&self, key: impl Into<String>, value: T) {
        let key = key.into();
        let now = Instant::now();
        let mut map = self.inner.write().await;

        // Evict expired entries first if at capacity
        if map.len() >= self.max_entries && !map.contains_key(&key) {
            map.retain(|_, v| v.expires_at > now);
        }
        // If still at capacity, evict the earliest-expiring entry
        if map.len() >= self.max_entries && !map.contains_key(&key) {
            if let Some(oldest_key) = map
                .iter()
                .min_by_key(|(_, v)| v.expires_at)
                .map(|(k, _)| k.clone())
            {
                map.remove(&oldest_key);
            }
        }

        map.insert(
            key,
            CacheEntry {
                value: Arc::new(value),
                expires_at: now + self.ttl,
            },
        );
    }

    pub async fn invalidate_prefix(&self, prefix: &str) {
        let mut map = self.inner.write().await;
        map.retain(|k, _| !k.starts_with(prefix));
    }

    pub async fn clear(&self) {
        let mut map = self.inner.write().await;
        map.clear();
    }
}
