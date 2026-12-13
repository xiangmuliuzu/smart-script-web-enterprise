import { getToken } from '../auth.js'

const MAX_CHAPTER_CACHE = 24
const cache = new Map()

function cacheKey(chapterId) {
  return `${getToken() || 'guest'}:${String(chapterId)}`
}

export function getCachedChapter(chapterId) {
  if (chapterId == null || chapterId === '') return null
  const key = cacheKey(chapterId)
  if (!cache.has(key)) return null
  const value = cache.get(key)
  // Refresh LRU recency
  cache.delete(key)
  cache.set(key, value)
  return value
}

export function setCachedChapter(chapterId, value) {
  if (chapterId == null || chapterId === '' || !value || value.readable === false) return
  const key = cacheKey(chapterId)
  if (cache.has(key)) cache.delete(key)
  else if (cache.size >= MAX_CHAPTER_CACHE) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) cache.delete(oldestKey)
  }
  cache.set(key, value)
}

export function clearChapterCache() {
  cache.clear()
}

export function scheduleChapterPrefetch(fetcher, chapterId) {
  if (chapterId == null || chapterId === '' || getCachedChapter(chapterId)) return () => {}
  let cancelled = false
  let controller = null
  const run = async () => {
    if (cancelled || getCachedChapter(chapterId)) return
    controller = typeof AbortController === 'function' ? new AbortController() : null
    try {
      const result = await fetcher(chapterId, controller ? { signal: controller.signal } : undefined)
      if (!cancelled && result && result.readable !== false) {
        setCachedChapter(chapterId, result)
      }
    } catch {
      /* 预取失败静默忽略，不影响当前阅读 */
    }
  }
  let handle = null
  const useIdle = typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function'
  if (useIdle) {
    handle = window.requestIdleCallback(() => { handle = null; run() }, { timeout: 1200 })
  } else {
    handle = setTimeout(() => { handle = null; run() }, 200)
  }
  return () => {
    cancelled = true
    if (handle != null) {
      if (useIdle && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(handle)
      else clearTimeout(handle)
      handle = null
    }
    controller?.abort()
  }
}
