import { test, describe } from 'node:test'
import assert from 'node:assert'
import { j, invalidateCache, invalidateCachePrefix, clearCache, getCacheStats } from '../src/api.js'

const originalFetch = globalThis.fetch

function setupFetch(handler) {
  return async (url, options = {}) => {
    if (handler) return handler(url, options)
    return new Response(JSON.stringify({ ok: true, url }), { status: 200 })
  }
}

describe('API cache', () => {
  test('returns cached data on cache hit', async () => {
    clearCache()
    const data = { id: 'abc', name: 'Test Mod' }
    let callCount = 0
    globalThis.fetch = async () => {
      callCount++
      return new Response(JSON.stringify(data), { status: 200 })
    }

    const result1 = await j('/project/abc')
    const result2 = await j('/project/abc')
    assert.strictEqual(callCount, 1, 'fetch should only be called once')
    assert.deepStrictEqual(result1, data)
    assert.deepStrictEqual(result2, data)
    clearCache()
  })

  test('cache expires after TTL', async () => {
    clearCache()
    const data = { id: 'abc', name: 'Test Mod' }
    let callCount = 0
    globalThis.fetch = async () => {
      callCount++
      return new Response(JSON.stringify(data), { status: 200 })
    }

    const realNow = Date.now
    let fakeNow = realNow()
    Date.now = () => fakeNow

    try {
      await j('/project/abc')
      assert.strictEqual(callCount, 1)

      fakeNow += 31 * 60 * 1000 // past project TTL (30 min)
      await j('/project/abc')
      assert.strictEqual(callCount, 2, 'fetch should be called again after TTL expiry')
    } finally {
      Date.now = realNow
      clearCache()
    }
  })

  test('cache evicts least-recently-used entries when over max size', async () => {
    clearCache()
    const stats = getCacheStats()
    assert.ok(stats.maxSize > 0, 'max cache size should be configured')

    const data = { id: 'test' }
    for (let i = 0; i < stats.maxSize + 5; i++) {
      const path = `/project/test${i}`
      globalThis.fetch = (url) => {
        if (url === `https://api.modrinth.com/v2${path}`) {
          return new Response(JSON.stringify({ ...data, id: `test${i}` }), { status: 200 })
        }
        return new Response(JSON.stringify({ ok: false }), { status: 404 })
      }
      await j(path)
    }

    const finalStats = getCacheStats()
    assert.ok(finalStats.size <= stats.maxSize, `cache size ${finalStats.size} should not exceed max ${stats.maxSize}`)
    clearCache()
  })

  test('does not cache failed responses', async () => {
    clearCache()
    let callCount = 0
    globalThis.fetch = async () => {
      callCount++
      return new Response(JSON.stringify({ error: 'not found' }), { status: 404 })
    }

    try {
      await j('/project/nonexistent')
      assert.fail('should have thrown')
    } catch (e) {
      // expected
    }

    try {
      await j('/project/nonexistent')
      assert.fail('should have thrown again')
    } catch (e) {
      // expected
    }

    assert.strictEqual(callCount, 2, 'failed request should not be cached')
    clearCache()
  })

  test('rejects when signal is already aborted', async () => {
    clearCache()
    const ac = new AbortController()
    ac.abort()

    try {
      await j('/project/abc', ac.signal)
      assert.fail('should have thrown for aborted signal')
    } catch (e) {
      assert.ok(e.message.includes('aborted'), 'error should mention abort')
    }
    clearCache()
  })

  test('deduplicates simultaneous requests for same path', async () => {
    clearCache()
    let callCount = 0
    let resolveFetch
    const fetchPromise = new Promise((resolve) => { resolveFetch = resolve })

    globalThis.fetch = async () => {
      callCount++
      return fetchPromise
    }

    const p1 = j('/project/dup')
    const p2 = j('/project/dup')

    resolveFetch(new Response(JSON.stringify({ id: 'dup' }), { status: 200 }))

    const [r1, r2] = await Promise.all([p1, p2])
    assert.strictEqual(callCount, 1, 'fetch should only be called once for duplicate requests')
    assert.deepStrictEqual(r1, { id: 'dup' })
    assert.deepStrictEqual(r2, { id: 'dup' })
    clearCache()
  })

  test('invalidateCache removes specific entry', async () => {
    clearCache()
    const data = { id: 'abc' }
    let callCount = 0
    globalThis.fetch = async () => {
      callCount++
      return new Response(JSON.stringify(data), { status: 200 })
    }

    await j('/project/abc')
    assert.strictEqual(callCount, 1)

    invalidateCache('/project/abc')

    await j('/project/abc')
    assert.strictEqual(callCount, 2, 'fetch should be called again after invalidation')
    clearCache()
  })

  test('invalidateCachePrefix removes matching entries', async () => {
    clearCache()
    let callCount = 0
    globalThis.fetch = async (url) => {
      callCount++
      const path = url.replace('https://api.modrinth.com/v2', '')
      return new Response(JSON.stringify({ path }), { status: 200 })
    }

    await j('/project/abc')
    await j('/project/def')
    await j('/search?q=test')

    assert.strictEqual(callCount, 3)

    invalidateCachePrefix('/project/')

    await j('/project/abc')
    await j('/search?q=test')

    assert.strictEqual(callCount, 4, 'only invalidated prefix entries should refetch')
    clearCache()
  })

  test('clearCache removes all entries', async () => {
    clearCache()
    let callCount = 0
    globalThis.fetch = async () => {
      callCount++
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }

    await j('/project/abc')
    await j('/project/def')
    assert.strictEqual(callCount, 2)

    clearCache()

    await j('/project/abc')
    assert.strictEqual(callCount, 3, 'fetch should be called again after clearCache')
    clearCache()
  })

  test('getCacheStats returns correct structure', async () => {
    clearCache()
    await j('/project/abc')
    const stats = getCacheStats()
    assert.ok(stats.size >= 1)
    assert.ok(stats.maxSize > 0)
    assert.ok(Array.isArray(stats.entries))
    if (stats.entries.length > 0) {
      assert.ok('path' in stats.entries[0])
      assert.ok('age' in stats.entries[0])
      assert.ok('ttl' in stats.entries[0])
      assert.ok('lastAccessed' in stats.entries[0])
    }
    clearCache()
  })

  test('different TTL for different endpoint types', async () => {
    clearCache()
    await j('/tag/game_version')
    const stats = getCacheStats()
    const gameVersionEntry = stats.entries.find((e) => e.path === '/tag/game_version')
    if (gameVersionEntry) {
      assert.ok(gameVersionEntry.ttl === 60 * 60 * 1000, 'game_version should have 1 hour TTL')
    }
    clearCache()
  })
})

// Restore original fetch
globalThis.fetch = originalFetch