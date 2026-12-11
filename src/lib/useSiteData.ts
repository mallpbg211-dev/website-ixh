import { useCallback, useEffect, useState } from 'react';
import type { PublicSitePayload } from './types';

export function useSiteData() {
  const [data, setData] = useState<PublicSitePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/public/site', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error('Gagal memuat data situs IX-H.');
      }
      const json = (await res.json()) as PublicSitePayload;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat memuat data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, loading, error, refresh };
}
