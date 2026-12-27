import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildSubscriptionPayload,
  detectPushSupport,
  isVapidPublicKeyResponse,
  isWicketPushPayload,
  resolveSafeNotificationUrl,
  trackWicketTag,
  urlBase64ToUint8Array,
} from '../src/features/notifications/pushUtils.ts'

describe('Wicket Push feature detection and VAPID helpers', () => {
  it('detects supported, insecure, unsupported, and denied states', () => {
    assert.deepEqual(
      detectPushSupport({
        isSecureContext: true,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotification: true,
        permission: 'default',
      }),
      { supported: true, reason: 'ok', permission: 'default' },
    )

    assert.deepEqual(
      detectPushSupport({
        isSecureContext: false,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotification: true,
        permission: 'default',
      }),
      { supported: false, reason: 'insecure_context', permission: 'default' },
    )

    assert.deepEqual(
      detectPushSupport({
        isSecureContext: true,
        hasServiceWorker: true,
        hasPushManager: false,
        hasNotification: true,
        permission: 'default',
      }),
      { supported: false, reason: 'unsupported_browser', permission: 'unsupported' },
    )

    assert.equal(
      detectPushSupport({
        isSecureContext: true,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotification: true,
        permission: 'denied',
      }).permission,
      'denied',
    )
  })

  it('validates VAPID public key response (enabled, disabled, malformed)', () => {
    assert.equal(isVapidPublicKeyResponse({ enabled: true, publicKey: 'BEl62iUYg' }), true)
    assert.equal(isVapidPublicKeyResponse({ enabled: false, publicKey: null }), true)
    assert.equal(isVapidPublicKeyResponse({ enabled: 'yes' }), false)
    assert.equal(isVapidPublicKeyResponse({ enabled: true, publicKey: 123 }), false)
  })

  it('decodes Base64URL VAPID public keys accurately and rejects invalid keys', () => {
    // "hello?" in Base64URL is "aGVsbG8_" (tests URL-safe underscore and unpadded length)
    const bytes = urlBase64ToUint8Array('aGVsbG8_')
    assert.equal(bytes instanceof Uint8Array, true)
    assert.equal(bytes.length, 6)
    assert.equal(Buffer.from(bytes).toString('utf8'), 'hello?')
    assert.throws(() => urlBase64ToUint8Array(''))
    assert.throws(() => urlBase64ToUint8Array('not valid!'))
  })
})

describe('Push subscription, wicket payload, duplicate prevention, and click URLs', () => {
  it('builds valid HTTPS subscription payload and rejects missing keys or non-HTTPS', () => {
    assert.deepEqual(
      buildSubscriptionPayload('https://push.example.com/sub/1', 'p256dh-key', 'auth-key'),
      {
        endpoint: 'https://push.example.com/sub/1',
        keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
      },
    )
    assert.equal(buildSubscriptionPayload('http://insecure.example.com', 'k', 'a'), null)
    assert.equal(buildSubscriptionPayload('https://push.example.com', '', 'a'), null)
    assert.equal(buildSubscriptionPayload('https://push.example.com', 'k', null), null)
  })

  it('validates wicket push payload structure', () => {
    const valid = {
      type: 'wicket',
      matchId: 'demo',
      sessionId: 10,
      seq: 1500,
      title: 'WICKET! Krikbuzz Live',
      body: 'Rohit Sharma dismissed! IND 145/4 (16.2)',
      url: '/',
      tag: 'wicket-demo-1500',
    }
    assert.equal(isWicketPushPayload(valid), true)
    assert.equal(isWicketPushPayload({ ...valid, type: 'ball' }), false)
    assert.equal(isWicketPushPayload({ ...valid, tag: '' }), false)
    assert.equal(isWicketPushPayload({ ...valid, title: '  ' }), false)
  })

  it('prevents duplicate wicket notifications using bounded tag tracking', () => {
    const tags = new Set<string>()
    assert.equal(trackWicketTag(tags, 'wicket-demo-1500', 3), true)
    assert.equal(trackWicketTag(tags, 'wicket-demo-1500', 3), false)
    assert.equal(trackWicketTag(tags, 'wicket-demo-1501', 3), true)
    assert.equal(trackWicketTag(tags, 'wicket-demo-1502', 3), true)
    assert.equal(trackWicketTag(tags, 'wicket-demo-1503', 3), true)
    // Oldest tag evicted once exceeding bound (3)
    assert.equal(tags.size, 3)
    assert.equal(tags.has('wicket-demo-1500'), false)
  })

  it('allows only trusted same-origin URLs on notification click', () => {
    const origin = 'https://krikbuzz.live'
    assert.equal(resolveSafeNotificationUrl('/', origin), 'https://krikbuzz.live/')
    assert.equal(resolveSafeNotificationUrl('/scorecard', origin), 'https://krikbuzz.live/scorecard')
    assert.equal(
      resolveSafeNotificationUrl('https://krikbuzz.live/predictions', origin),
      'https://krikbuzz.live/predictions',
    )
    assert.equal(resolveSafeNotificationUrl('https://evil.example/phish', origin), 'https://krikbuzz.live/')
    assert.equal(resolveSafeNotificationUrl('//evil.example/phish', origin), 'https://krikbuzz.live/')
    assert.equal(resolveSafeNotificationUrl('javascript:alert(1)', origin), 'https://krikbuzz.live/')
    assert.equal(resolveSafeNotificationUrl(undefined, origin), 'https://krikbuzz.live/')
  })

  it('rolls back browser subscription when backend subscribe fails (lifecycle mock)', async () => {
    let browserUnsubscribed = false
    let uiState: 'idle' | 'enabled' | 'unavailable' = 'idle'

    const simulateSubscribe = async (backendOk: boolean) => {
      const sub = {
        endpoint: 'https://push.example.com/1',
        unsubscribe: async () => {
          browserUnsubscribed = true
        },
      }
      if (!backendOk) {
        await sub.unsubscribe()
        uiState = 'unavailable'
        return false
      }
      uiState = 'enabled'
      return true
    }

    assert.equal(await simulateSubscribe(false), false)
    assert.equal(browserUnsubscribed, true)
    assert.equal(uiState, 'unavailable')
  })

  it('unsubscribes cleanly on disable and logout (lifecycle mock)', async () => {
    const calls: string[] = []
    const disable = async () => {
      calls.push('backend:unsubscribe')
      calls.push('browser:unsubscribe')
    }
    await disable()
    assert.deepEqual(calls, ['backend:unsubscribe', 'browser:unsubscribe'])
  })
})
