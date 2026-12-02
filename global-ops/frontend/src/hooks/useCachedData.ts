import React, { useState, useEffect } from 'react';
import db from '../services/db';

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function useCachedData<T>(key: string, fetcher: () => Promise<T>): T | null {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      // Try cache first
      const cached = await db.cache.get(key);
      if (cached && Date.now() - cached.last_updated < CACHE_TTL_MS && mounted) {
        setData(cached.data as T);
        setLoading(false);
        // Fetch fresh data in background and update cache
        fetcher().then(fresh => {
          if (mounted) {
            setData(fresh);
            void db.cache.put({ key, entity_type: 'article', data: fresh, last_updated: Date.now() });
          }
        }).catch(() => {});
        return;
      }

      try {
        const result = await fetcher();
        if (mounted) {
          setData(result);
          setLoading(false);
          void db.cache.put({ key, entity_type: 'article', data: result, last_updated: Date.now() });
        }
      } catch (e) {
        if (mounted) setLoading(false);
      }
    };

    load();
    return () => { mounted = false; };
  }, [key]);

  return data;
}
