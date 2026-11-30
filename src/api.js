import { T, typeOf, loaderSet } from './types.js'

const BASE = 'https://api.modrinth.com/v2'
const enc = (a) => encodeURIComponent(JSON.stringify(a))

// Cache entry structure
// { data, timestamp, ttl, lastAccessed }
const cache = new Map()

// In-flight requests for deduplication: path -> Promise
const inFlight = new Map()

// Maximum number of cache entries (bounds memory usage)
const MAX_CACHE_SIZE = 200

// TTL by endpoint type (in milliseconds)
const TTL_BY_TYPE = {
  game_version: 60 * 60 * 1000,   // 1 hour - game versions change infrequently
  search: 10 * 60 * 1000,         // 10 minutes - search results
  project: 30 * 60 * 1000,        // 30 minutes - project metadata
  version: 15 * 60 * 1000,        // 15 minutes - version metadata
  default: 5 * 60 * 1000,         // 5 minutes - fallback
}

/**
 * Determine the cache TTL category for a given API path.
 */
function cacheTypeForPath(path) {
  if (path === '/tag/game_version' || path.startsWith('/tag/')) return 'game_version'
  if (path.startsWith('/search')) return 'search'
  if (path.startsWith('/project/')) return 'project'
  if (path.startsWith('/version/')) return 'version'
  return 'default'
}

/**
 * Get the TTL for a given path.
 */
function getTtl(path) {
  return TTL_BY_TYPE[cacheTypeForPath(path)]
}

/**
 * Evict expired entries and enforce max cache size using LRU eviction.
 */
function pruneCache() {
  const now = Date.now()
  const expired = []

  // Remove expired entries
  for (const [path, entry] of cache) {
    if (now - entry.timestamp > entry.ttl) {
      expired.push(path)
    }
  }
  for (const path of expired) {
    cache.delete(path)
  }

  // If still over max size, evict least-recently-used entries
  if (cache.size > MAX_CACHE_SIZE) {
    const entries = [...cache.entries()].sort((a, b) => a[1].lastAccessed - b[1].lastAccessed)
    const toEvict = entries.slice(0, cache.size - MAX_CACHE_SIZE)
    for (const [path] of toEvict) {
      cache.delete(path)
    }
  }
}

/**
 * Check if the abort signal is already triggered.
 */
function isAborted(signal) {
  return signal && signal.aborted
}

/**
 * Register an abort listener that rejects a promise if the signal aborts.
 * Returns a cleanup function to remove the listener.
 */
function linkAbort(signal, promise, onAbort) {
  if (!signal || signal.aborted) return () => {}
  const handler = () => {
    onAbort()
  }
  signal.addEventListener('abort', handler, { once: true })
  return () => signal.removeEventListener('abort', handler)
}

/**
 * Fetch data from the Modrinth API with caching, deduplication, and abort support.
 *
 * @param {string} path - API path (e.g. '/project/abc123')
 * @param {AbortSignal} [signal] - AbortSignal for cancellation
 * @returns {Promise<any>} Parsed JSON response
 */
export async function j(path, signal) {
  // If already aborted, do not consult cache or start a request
  if (isAborted(signal)) {
    throw new Error('Request aborted')
  }

  const now = Date.now()

  // Check cache for a valid entry
  const cached = cache.get(path)
  if (cached && now - cached.timestamp < cached.ttl) {
    // Signal abort check before returning cached data
    if (isAborted(signal)) {
      throw new Error('Request aborted')
    }
    cached.lastAccessed = now
    return cached.data
  }

  // Return in-flight promise for duplicate requests (deduplication)
  const existing = inFlight.get(path)
  if (existing) {
    try {
      return await existing
    } finally {
      if (isAborted(signal)) {
        throw new Error('Request aborted')
      }
    }
  }

  // Start a new fetch
  const fetchPromise = (async () => {
    try {
      const r = await fetch(BASE + path, { signal })
      if (r.status === 429) {
        throw new Error('Modrinth rate limit reached. Wait a moment and retry.')
      }
      if (!r.ok) {
        throw new Error(`Modrinth returned ${r.status} for ${path}`)
      }
      const data = await r.json()

      // Only cache successful responses
      cache.set(path, {
        data,
        timestamp: now,
        ttl: getTtl(path),
        lastAccessed: now,
      })
      pruneCache()

      return data
    } finally {
      // Remove from in-flight map when request completes
      inFlight.delete(path)
    }
  })()

  // Store the promise for deduplication
  inFlight.set(path, fetchPromise)

  // Link abort: if signal aborts, we don't reject the in-flight promise
  // (other callers may still want it), but we stop waiting for this caller.
  const unlink = linkAbort(signal, fetchPromise, () => {
    // Don't reject the shared promise; just let this caller's await throw
  })

  try {
    return await fetchPromise
  } finally {
    unlink()
  }
}

/**
 * Invalidate (remove) a specific cache entry by path.
 */
export function invalidateCache(path) {
  cache.delete(path)
  inFlight.delete(path)
}

/**
 * Invalidate all cache entries matching a prefix.
 */
export function invalidateCachePrefix(prefix) {
  for (const path of cache.keys()) {
    if (path.startsWith(prefix)) {
      cache.delete(path)
    }
  }
  for (const path of inFlight.keys()) {
    if (path.startsWith(prefix)) {
      inFlight.delete(path)
    }
  }
}

/**
 * Clear the entire cache.
 */
export function clearCache() {
  cache.clear()
  inFlight.clear()
}

/**
 * Get cache statistics for debugging/monitoring.
 */
export function getCacheStats() {
  return {
    size: cache.size,
    maxSize: MAX_CACHE_SIZE,
    entries: [...cache.entries()].map(([path, entry]) => ({
      path,
      age: Date.now() - entry.timestamp,
      ttl: entry.ttl,
      lastAccessed: entry.lastAccessed,
    })),
  }
}

export const gameVersions = async () =>
  (await j('/tag/game_version')).filter((v) => v.version_type === 'release').map((v) => v.version)
// Only mods and modpacks are filtered by loader; resource packs, shaders and data packs are not.
export const versionsPath = (id, gv, type, loader) =>
  `/project/${id}/version?game_versions=${enc([gv])}${T[typeOf(type)].loader ? `&loaders=${enc(loaderSet(typeOf(type), loader))}` : ''}`
export function search({ query, version, loader, sort, offset, type, category }, signal) {
  const t = typeOf(type)
  const facets = [[`project_type:${T[t].ptype || t}`], [`versions:${version}`]]
  if (T[t].loader) facets.push(loaderSet(t, loader).map((c) => `categories:${c}`))
  if (category) facets.push([`categories:${category}`])
  return j(`/search?query=${encodeURIComponent(query)}&facets=${enc(facets)}&index=${sort}&offset=${offset}&limit=20`, signal)
}
const noRelease = (type, loader, gv) => `No ${T[type].loader ? loader + ' ' : ''}release for Minecraft ${gv}`
// Recursively resolves required dependencies. `loaders` is { loader, ploader }: the mod loader and the plugin platform.
export async function resolve(roots, gv, loaders) {
  const out = new Map()
  const pick = (t) => (t === 'plugin' ? loaders.ploader : loaders.loader)
  async function visit(id, by, hint) {
    if (out.has(id)) { if (by) out.get(id).requiredBy.add(by); return }
    const e = { id, title: id, type: 'mod', requiredBy: new Set(by ? [by] : []), root: false, optIds: [], incompat: [] }
    out.set(id, e)
    const p = await j(`/project/${id}`)
    e.title = p.title; e.slug = p.slug; e.icon = p.icon_url; e.type = typeOf(p.project_type)
    // Plugins are "mod" projects on Modrinth, so a plugin (or a dependency of one) keeps the plugin type.
    if (e.type === 'mod' && hint === 'plugin') e.type = 'plugin'
    const L = pick(e.type)
    e.client = p.client_side; e.server = p.server_side
    const vers = await j(versionsPath(id, gv, e.type, L))
    const v = vers.find((x) => x.version_type === 'release') || vers[0]
    if (!v) { e.error = noRelease(e.type, L, gv); return }
    e.version = v
    e.file = v.files.find((f) => f.primary) || v.files[0]
    for (const d of v.dependencies || []) {
      if (d.dependency_type === 'optional' && d.project_id) e.optIds.push(d.project_id)
      if (d.dependency_type === 'incompatible' && d.project_id) e.incompat.push(d.project_id)
      if (d.dependency_type !== 'required') continue
      let pid = d.project_id
      if (!pid && d.version_id) pid = (await j(`/version/${d.version_id}`)).project_id
      if (pid) await visit(pid, p.title, e.type)
    }
  }
  // A few roots are resolved in parallel to keep large selections fast without hammering the API.
  const queue = [...roots]
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const r = queue.shift()
      try { await visit(r.id, null, r.type) } catch (err) {
        out.set(r.id, { id: r.id, title: r.title, type: typeOf(r.type), requiredBy: new Set(), error: err.message })
      }
      if (out.has(r.id)) out.get(r.id).root = true
    }
  }))
  const ids = new Set()
  for (const e of out.values()) for (const i of e.optIds || []) if (!out.has(i)) ids.add(i)
  const optional = []
  for (const id of [...ids].slice(0, 8)) {
    try { const p = await j(`/project/${id}`); optional.push({ id, title: p.title, type: typeOf(p.project_type) }) } catch {}
  }
  // Keep the user's selection order, then the dependencies.
  const first = roots.map((r) => out.get(r.id)).filter(Boolean)
  const arr = [...new Set([...first, ...out.values()])]
  arr.optional = optional
  return arr
}
const PACK_DIRS = ['mods/', 'resourcepacks/', 'shaderpacks/']
// Maps the files of an .mrpack to Modrinth projects using their SHA-1 hashes.
export async function mrpackToMods(index) {
  const hashes = (index.files || []).filter((f) => PACK_DIRS.some((d) => f.path?.startsWith(d))).map((f) => f.hashes?.sha1).filter(Boolean)
  if (!hashes.length) throw new Error('No downloadable mods, resource packs or shaders found in this pack')
  const r = await fetch(BASE + '/version_files', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hashes, algorithm: 'sha1' }) })
  if (!r.ok) throw new Error('Modrinth returned ' + r.status)
  const map = await r.json()
  const ids = [...new Set(Object.values(map).map((v) => v.project_id))]
  const projs = ids.length ? await j(`/projects?ids=${enc(ids)}`) : []
  return { mods: projs.map((p) => ({ id: p.id, title: p.title, type: typeOf(p.project_type) })), missing: hashes.length - Object.keys(map).length }
}