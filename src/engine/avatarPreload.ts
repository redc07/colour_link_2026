import { AVATAR_MAP, DEVILS_PLAN_3_AVATARS } from '../data/avatars';
import { AvatarId } from '../types/game';

/**
 * In-memory preloader & decoder for all 32 pixel-art contestant avatars (16 default + 16 thinking).
 * Stores pre-decoded `blob:` ObjectURLs and retains the decoded HTMLImageElement instances so
 * switching avatars or toggling thinking state never hits the network or waits on HTTP 304 checks.
 */

const resolvedUrlMap = new Map<string, string>();
const decodedImageCache = new Map<string, HTMLImageElement>();
const inflightMap = new Map<string, Promise<string>>();
const listeners = new Map<string, Set<() => void>>();

let preloadAllStarted = false;

function notifyListeners(url: string) {
  const subs = listeners.get(url);
  if (!subs) return;
  for (const cb of subs) {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  }
}

export function getCachedAvatarSrc(url: string): string {
  return resolvedUrlMap.get(url) ?? url;
}

export function isAvatarCached(url: string): boolean {
  return resolvedUrlMap.has(url);
}

export function subscribeAvatarCached(url: string, cb: () => void): () => void {
  if (resolvedUrlMap.has(url)) {
    return () => {};
  }
  let set = listeners.get(url);
  if (!set) {
    set = new Set();
    listeners.set(url, set);
  }
  set.add(cb);
  return () => {
    const cur = listeners.get(url);
    if (!cur) return;
    cur.delete(cb);
    if (cur.size === 0) listeners.delete(url);
  };
}

export function preloadAvatarUrl(url: string): Promise<string> {
  if (typeof window === 'undefined' || !url) {
    return Promise.resolve(url);
  }

  const cached = resolvedUrlMap.get(url);
  if (cached) {
    return Promise.resolve(cached);
  }

  const inflight = inflightMap.get(url);
  if (inflight) {
    return inflight;
  }

  const task = (async () => {
    try {
      const res = await fetch(url, { cache: 'force-cache', credentials: 'same-origin' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);

      const img = new Image();
      img.decoding = 'sync';
      img.src = objectUrl;
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      } else {
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
      }

      decodedImageCache.set(url, img);
      resolvedUrlMap.set(url, objectUrl);
      notifyListeners(url);
      return objectUrl;
    } catch {
      // Fallback: warm standard browser image cache
      try {
        const img = new Image();
        img.src = url;
        decodedImageCache.set(url, img);
      } catch {
        // ignore
      }
      return url;
    } finally {
      inflightMap.delete(url);
    }
  })();

  inflightMap.set(url, task);
  return task;
}

export function preloadAvatarPair(avatarId?: AvatarId | null): void {
  if (!avatarId) return;
  const def = AVATAR_MAP[avatarId];
  if (!def) return;
  void preloadAvatarUrl(def.imageUrl);
  void preloadAvatarUrl(def.thinkingImageUrl);
}

/**
 * Preload all 32 avatar images (16 default + 16 thinking) in bounded parallel waves
 * so avatar switching in Settings, Onboarding, and In-Game is instantaneous (0ms).
 */
export function preloadAllAvatars(priorityAvatarId?: AvatarId | null): void {
  if (typeof window === 'undefined') return;

  if (priorityAvatarId) {
    preloadAvatarPair(priorityAvatarId);
  }

  if (preloadAllStarted) return;
  preloadAllStarted = true;

  const queue: string[] = [];
  const seen = new Set<string>();
  const push = (u: string) => {
    if (!u || seen.has(u) || resolvedUrlMap.has(u)) return;
    seen.add(u);
    queue.push(u);
  };

  // Prioritize active avatar first (both poses)
  if (priorityAvatarId && AVATAR_MAP[priorityAvatarId]) {
    push(AVATAR_MAP[priorityAvatarId].imageUrl);
    push(AVATAR_MAP[priorityAvatarId].thinkingImageUrl);
  }

  // Then all default poses (shown in grids), followed by all thinking poses
  for (const av of DEVILS_PLAN_3_AVATARS) {
    push(av.imageUrl);
  }
  for (const av of DEVILS_PLAN_3_AVATARS) {
    push(av.thinkingImageUrl);
  }

  const CONCURRENCY = 8;
  let cursor = 0;

  const runWorker = async () => {
    while (cursor < queue.length) {
      const nextUrl = queue[cursor++];
      await preloadAvatarUrl(nextUrl);
    }
  };

  for (let i = 0; i < Math.min(CONCURRENCY, queue.length); i++) {
    void runWorker();
  }
}
