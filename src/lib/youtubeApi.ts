export interface YouTubePlayerInstance {
  destroy?: () => void;
  getCurrentTime?: () => number;
  getPlayerState?: () => number;
}

export interface YouTubeNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      host?: string;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YouTubePlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YouTubePlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YouTubePlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let pendingLoader: Promise<YouTubeNamespace> | null = null;

/**
 * Memuat YouTube IFrame API secara malas (lazy) hanya saat video YouTube berkategori "random" dibuka.
 * Jika gagal / diblokir CSP / offline, me-reject secara aman agar pemutar dapat fallback ke embed biasa.
 */
export function loadYouTubeIframeApi(timeoutMs = 6000): Promise<YouTubeNamespace> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('YouTube API hanya tersedia di browser.'));
  }

  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }

  if (pendingLoader) {
    return pendingLoader;
  }

  pendingLoader = new Promise<YouTubeNamespace>((resolve, reject) => {
    let settled = false;
    const prevCallback = window.onYouTubeIframeAPIReady;

    const cleanup = () => {
      window.clearTimeout(timerId);
    };

    const fail = (reason: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      pendingLoader = null;
      reject(new Error(reason));
    };

    const timerId = window.setTimeout(() => {
      fail('YouTube IFrame API tidak merespons tepat waktu.');
    }, timeoutMs);

    window.onYouTubeIframeAPIReady = () => {
      try {
        prevCallback?.();
      } catch {
        // ignore previous callback errors
      }
      if (settled) return;
      if (window.YT && typeof window.YT.Player === 'function') {
        settled = true;
        cleanup();
        resolve(window.YT);
      } else {
        fail('Objek window.YT.Player tidak tersedia.');
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (existingScript) {
      existingScript.addEventListener(
        'error',
        () => fail('Gagal memuat skrip YouTube IFrame API.'),
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => fail('Gagal memuat skrip YouTube IFrame API.');
    document.head.appendChild(script);
  });

  return pendingLoader;
}
