import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Generates a versioned, strictly allowlisted service worker (`dist/sw.js`)
 * after each production build without adding external PWA dependencies.
 * Never caches /api/*, /ws, non-GET requests, cross-origin requests, or Authorization headers.
 */
function krikbuzzServiceWorkerPlugin(): Plugin {
  return {
    name: 'krikbuzz-service-worker',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(import.meta.dirname, 'dist')
      const assetsDir = path.join(distDir, 'assets')
      const assetFiles: string[] = fs.existsSync(assetsDir)
        ? fs
            .readdirSync(assetsDir)
            .filter((name) => !name.endsWith('.map'))
            .sort()
            .map((name) => `/assets/${name}`)
        : []

      const staticShell = [
        '/',
        '/index.html',
        '/manifest.webmanifest',
        '/favicon.svg',
        '/ball.svg',
        '/icons/icon-192.png',
        '/icons/icon-512.png',
        '/icons/icon-maskable-512.png',
        '/icons/apple-touch-icon.png',
      ]

      const precacheUrls = Array.from(new Set([...staticShell, ...assetFiles]))
      const versionHash = crypto
        .createHash('sha256')
        .update(precacheUrls.join('|'))
        .update(fs.existsSync(path.join(distDir, 'index.html')) ? fs.readFileSync(path.join(distDir, 'index.html')) : '')
        .digest('hex')
        .slice(0, 12)

      const swSource = `/* Krikbuzz Live Service Worker — Version ${versionHash} */
const CACHE_PREFIX = 'krikbuzz-shell-';
const CACHE_NAME = CACHE_PREFIX + '${versionHash}';
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

function isCacheableStaticRequest(request) {
  if (request.method !== 'GET') return false;
  if (request.headers.has('Authorization')) return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  // Never cache any API route, WebSocket endpoint, auth call, or dev preview query.
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') return false;
  if (url.pathname.startsWith('/ws')) return false;
  if (url.searchParams.has('preview')) return false;
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((obsoleteKey) => caches.delete(obsoleteKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Wicket Web Push handling — duplicate-safe and strictly same-origin on click.
const seenWicketTags = new Set();

function recordWicketTag(tag) {
  if (seenWicketTags.has(tag)) return false;
  seenWicketTags.add(tag);
  if (seenWicketTags.size > 50) {
    const oldest = seenWicketTags.values().next().value;
    if (oldest !== undefined) seenWicketTags.delete(oldest);
  }
  return true;
}

function resolveSafeUrl(rawUrl) {
  const origin = self.location.origin;
  const fallback = origin + '/';
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallback;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('//')) return fallback;
  try {
    const parsed = new URL(trimmed, origin);
    if (parsed.origin !== origin) return fallback;
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return fallback;
    return parsed.toString();
  } catch {
    return fallback;
  }
}

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload;
  try {
    payload = event.data.json();
  } catch {
    return;
  }

  if (
    !payload ||
    payload.type !== 'wicket' ||
    typeof payload.matchId !== 'string' ||
    typeof payload.title !== 'string' ||
    !payload.title.trim() ||
    typeof payload.body !== 'string' ||
    !payload.body.trim() ||
    typeof payload.tag !== 'string' ||
    !payload.tag.trim()
  ) {
    return;
  }

  const tag = payload.tag.trim();
  if (!recordWicketTag(tag)) return;

  const targetUrl = resolveSafeUrl(payload.url);

  event.waitUntil(
    self.registration.getNotifications({ tag }).then((existing) => {
      if (existing && existing.length > 0) return undefined;
      return self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag,
        renotify: false,
        data: { url: targetUrl, matchId: payload.matchId },
      });
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = resolveSafeUrl(event.notification.data && event.notification.data.url);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!isCacheableStaticRequest(request)) {
    return;
  }

  // SPA Navigation (e.g. /, /scorecard): network-first with cached app shell fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const fallback = await cache.match('/index.html');
          if (fallback) return fallback;
          return new Response('Offline — please reconnect and try again.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        })
    );
    return;
  }

  // Versioned static app shell assets: cache-first, populating cache on miss for valid same-origin static files.
  const url = new URL(request.url);
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.woff2');

  if (!isStaticAsset) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      });
    })
  );
});
`
      fs.writeFileSync(path.join(distDir, 'sw.js'), swSource, 'utf8')
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), krikbuzzServiceWorkerPlugin()],
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      '/ws': { target: 'ws://localhost:8080', ws: true },
    },
  },
})
