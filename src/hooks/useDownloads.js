/**
 * Hook for managing download state and operations.
 * Encapsulates: download progress, cancellation, retry, and installer integration.
 */

import { useState, useRef, useCallback } from 'react'
import { createDownloadService } from '../services/downloader.js'

export function useDownloads() {
  const [dl, setDl] = useState(null)
  const cancel = useRef(null)
  const lastZip = useRef(null)

  const cancelDownload = useCallback(() => {
    cancel.current?.abort()
  }, [])

  const retryFailed = useCallback(() => {
    if (!dl?.failed?.length || dl?.running) return null
    const failedMods = dl.failed.map((f) => ({
      id: f.id,
      title: f.title,
      type: f.type
    }))
    return { failedMods, clearDl: () => setDl(null) }
  }, [dl])

  const createDownloader = useCallback((config) => {
    return createDownloadService(config)
  }, [])

  const resetDownload = useCallback(() => {
    setDl(null)
  }, [])

  return {
    dl,
    setDl,
    cancel,
    lastZip,
    cancelDownload,
    retryFailed,
    createDownloader,
    resetDownload
  }
}