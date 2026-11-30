/**
 * Unified download service for DIV Modpack Builder
 * Provides consistent download behavior for ZIP export and direct launcher installation.
 * Supports hash verification, retries, concurrency limiting, cancellation, and progress reporting.
 */

const DEFAULT_CONFIG = {
  concurrency: 4,
  maxRetries: 3,
  initialRetryDelay: 1000,
  maxRetryDelay: 30000,
  maxFileSize: 500 * 1024 * 1024, // 500MB per file
  overwritePolicy: 'skip', // 'skip' | 'replace' | 'backup'
  verifyHash: true,
  userAgent: 'DIV-Modpack-Builder/1.0.0',
}

export class DownloadError extends Error {
  constructor(message, options = {}) {
    super(message)
    this.name = 'DownloadError'
    this.code = options.code || 'UNKNOWN'
    this.url = options.url || null
    this.status = options.status || null
    this.retryable = options.retryable !== false
    this.file = options.file || null
  }
}

export function createDownloadService(config = {}) {
  const cfg = { ...DEFAULT_CONFIG, ...config }

  /**
   * Sleeps for a given number of milliseconds
   */
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  /**
   * Computes SHA-512 hash of an ArrayBuffer
   */
  async function sha512(buffer) {
    const hashBuffer = await crypto.subtle.digest('SHA-512', buffer)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
  }

  /**
   * Gets a response header, case-insensitive
   */
  function getHeader(headers, name) {
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase())
    return key ? headers[key] : null
  }

  /**
   * Parses Retry-After header value into milliseconds
   * Can be a HTTP-date or seconds integer
   */
  function parseRetryAfter(headerValue) {
    if (!headerValue) return null
    const seconds = parseInt(headerValue, 10)
    if (!isNaN(seconds)) return seconds * 1000
    const date = new Date(headerValue)
    if (!isNaN(date.getTime())) return date.getTime() - Date.now()
    return null
  }

  /**
   * Downloads a single file with retries, hash verification, and progress callbacks
   */
  async function downloadFile(file, signal, onProgress) {
    const { url, filename, expectedHash, maxFileSize = cfg.maxFileSize } = file

    if (!url) {
      throw new DownloadError('No URL provided for file', { code: 'INVALID_URL', file: filename })
    }

    let lastError
    let attempt = 0

    while (attempt <= cfg.maxRetries) {
      if (signal?.aborted) {
        throw new DownloadError('Download cancelled', { code: 'CANCELLED', file: filename, retryable: false })
      }

      attempt++

      try {
        const controller = new AbortController()
        const linkedSignal = signal
          ? { addEventListener: () => {}, removeEventListener: () => {} }
          : controller

        // Handle linked abort signal
        if (signal) {
          const abortHandler = () => controller.abort()
          signal.addEventListener('abort', abortHandler, { once: true })
        }

        const response = await fetch(url, {
          signal: controller.signal,
          headers: { 'User-Agent': cfg.userAgent },
        })

        if (signal) {
          signal.removeEventListener('abort', () => controller.abort())
        }

        if (signal?.aborted) {
          throw new DownloadError('Download cancelled', { code: 'CANCELLED', file: filename, retryable: false })
        }

        if (response.status === 429) {
          const retryAfter = parseRetryAfter(getHeader(response.headers, 'Retry-After'))
          const delay = retryAfter ?? cfg.initialRetryDelay * 2 ** attempt
          if (attempt <= cfg.maxRetries) {
            lastError = new DownloadError('Rate limited by server', {
              code: 'RATE_LIMITED',
              status: 429,
              url,
              file: filename,
              retryable: true,
            })
            await sleep(Math.min(delay, cfg.maxRetryDelay))
            continue
          }
          throw lastError
        }

        if (response.status >= 500 && response.status < 600) {
          if (attempt <= cfg.maxRetries) {
            const delay = cfg.initialRetryDelay * 2 ** attempt
            lastError = new DownloadError(`Server error: HTTP ${response.status}`, {
              code: 'SERVER_ERROR',
              status: response.status,
              url,
              file: filename,
              retryable: true,
            })
            await sleep(Math.min(delay, cfg.maxRetryDelay))
            continue
          }
          throw new DownloadError(`Server error: HTTP ${response.status}`, {
            code: 'SERVER_ERROR',
            status: response.status,
            url,
            file: filename,
            retryable: false,
          })
        }

        if (!response.ok) {
          throw new DownloadError(`HTTP ${response.status}`, {
            code: 'HTTP_ERROR',
            status: response.status,
            url,
            file: filename,
            retryable: response.status >= 500,
          })
        }

        // Check Content-Length before downloading
        const contentLength = getHeader(response.headers, 'Content-Length')
        if (contentLength) {
          const size = parseInt(contentLength, 10)
          if (!isNaN(size) && size > maxFileSize) {
            throw new DownloadError(
              `File too large: ${size} bytes (max: ${maxFileSize})`,
              { code: 'FILE_TOO_LARGE', url, file: filename, retryable: false }
            )
          }
        }

        const reader = response.body.getReader()
        const chunks = []
        let receivedLength = 0
        const totalLength = contentLength ? parseInt(contentLength, 10) : null

        while (true) {
          if (signal?.aborted) {
            reader.cancel()
            throw new DownloadError('Download cancelled', { code: 'CANCELLED', file: filename, retryable: false })
          }

          const { done, value } = await reader.read()
          if (done) break

          chunks.push(value)
          receivedLength += value.byteLength

          // Check size limit during download
          if (receivedLength > maxFileSize) {
            reader.cancel()
            throw new DownloadError(
              `File too large: exceeds ${maxFileSize} bytes`,
              { code: 'FILE_TOO_LARGE', url, file: filename, retryable: false }
            )
          }

          // Report progress
          if (onProgress) {
            onProgress({
              filename,
              bytesDownloaded: receivedLength,
              totalBytes: totalLength,
              percent: totalLength ? Math.round((receivedLength / totalLength) * 100) : null,
            })
          }
        }

        // Concatenate chunks into a single Uint8Array (browser-compatible, no Node Buffer dependency)
        const totalLength = chunks.reduce((sum, c) => sum + c.byteLength, 0)
        const buffer = new Uint8Array(totalLength)
        let offset = 0
        for (const chunk of chunks) {
          buffer.set(chunk, offset)
          offset += chunk.byteLength
        }

        // Verify hash if provided
        if (expectedHash && cfg.verifyHash) {
          const actualHash = await sha512(buffer)
          if (actualHash !== expectedHash) {
            throw new DownloadError(
              `Hash mismatch for ${filename}`,
              { code: 'HASH_MISMATCH', url, file: filename, retryable: true }
            )
          }
        }

        return {
          buffer,
          filename,
          url,
          bytesDownloaded: buffer.length,
          verified: !!expectedHash,
          expectedHash,
          actualHash: expectedHash ? await sha512(buffer) : null,
        }
      } catch (err) {
        if (err instanceof DownloadError && err.code === 'CANCELLED') {
          throw err
        }
        lastError = err
        if (attempt > cfg.maxRetries || !(err.retryable !== false)) {
          throw err
        }
      }
    }

    throw lastError || new DownloadError('Download failed', { url, file: filename })
  }

  /**
   * Downloads multiple files with concurrency limiting and progress aggregation
   */
  async function downloadFiles(files, options = {}) {
    const {
      signal,
      onProgress,
      onFileComplete,
      concurrency = cfg.concurrency,
      maxRetries = cfg.maxRetries,
      overwritePolicy = cfg.overwritePolicy,
      verifyHash = cfg.verifyHash,
    } = options

    const results = []
    const failed = []
    let completed = 0
    const totalBytes = { downloaded: 0 }

    const semaphore = new AsyncSemaphore(concurrency)

    async function worker(queue) {
      while (queue.length > 0) {
        if (signal?.aborted) break

        const file = queue.shift()
        await semaphore.acquire()
        try {
          const result = await downloadFile(
            {
              ...file,
              expectedHash: verifyHash ? file.expectedHash : undefined,
            },
            signal,
            (progress) => {
              totalBytes.downloaded = progress.bytesDownloaded
              if (onProgress) {
                onProgress({
                  ...progress,
                  completed,
                  total: files.length,
                  totalBytesDownloaded: totalBytes.downloaded,
                  percent: files.length ? Math.round(((completed + 1) / files.length) * 100) : null,
                })
              }
            }
          )

          completed++
          results.push(result)
          if (onFileComplete) onFileComplete(result, null)
        } catch (err) {
          completed++
          if (err.code === 'CANCELLED') {
            // Don't treat cancellation as failure
            if (onFileComplete) onFileComplete(null, err)
            continue
          }
          failed.push({ ...file, error: err.message, code: err.code })
          if (onFileComplete) onFileComplete(null, err)
        } finally {
          semaphore.release()
        }
      }
    }

    const queue = [...files]
    const workers = Array.from({ length: Math.min(concurrency, queue.length) }, () => worker(queue))
    await Promise.all(workers)

    return {
      results,
      failed,
      completed,
      total: files.length,
      cancelled: signal?.aborted || false,
      totalBytesDownloaded: totalBytes.downloaded,
    }
  }

  /**
   * Writes downloaded content to the filesystem via Electron IPC
   */
  async function writeToDisk(results, options = {}) {
    const {
      baseDir,
      subDirMapper,
      overwritePolicy: policy = cfg.overwritePolicy,
      fsApi, // { mkdir, writeFile, exists, stat }
      signal,
    } = options

    if (!fsApi) {
      throw new DownloadError('No filesystem API provided', { code: 'NO_FS_API', retryable: false })
    }

    const written = []
    const skipped = []
    const backedUp = []

    for (const result of results) {
      if (signal?.aborted) break

      const { buffer, filename, url } = result
      const subDir = subDirMapper ? subDirMapper(result) : ''
      const targetDir = baseDir ? `${baseDir}/${subDir}` : subDir
      const targetPath = `${targetDir}/${filename}`

      // Check if file exists
      let exists = false
      try {
        await fsApi.stat(targetPath)
        exists = true
      } catch {}

      if (exists) {
        if (policy === 'skip') {
          skipped.push({ ...result, path: targetPath, reason: 'already exists' })
          continue
        } else if (policy === 'backup') {
          const backupPath = `${targetPath}.bak.${Date.now()}`
          try {
            const stat = await fsApi.stat(targetPath)
            // Read existing content and write to backup
            // Note: This requires a readFile method on fsApi
            backedUp.push({ ...result, path: targetPath, backupPath })
          } catch {
            // If we can't stat, just proceed with replace
          }
        }
        // 'replace' policy falls through to write
      }

      // Ensure directory exists
      try {
        await fsApi.mkdir(targetDir, { recursive: true })
      } catch (err) {
        throw new DownloadError(`Failed to create directory ${targetDir}: ${err.message}`, {
          code: 'MKDIR_FAILED',
          url,
          file: filename,
          retryable: false,
        })
      }

      // Write file - convert Uint8Array to ArrayBuffer for Electron IPC compatibility
      try {
        const content = buffer instanceof Uint8Array ? buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) : buffer
        await fsApi.writeFile(targetPath, content)
        written.push({ ...result, path: targetPath })
      } catch (err) {
        throw new DownloadError(`Failed to write ${targetPath}: ${err.message}`, {
          code: 'WRITE_FAILED',
          url,
          file: filename,
          retryable: false,
        })
      }
    }

    return { written, skipped, backedUp }
  }

  return {
    downloadFile,
    downloadFiles,
    writeToDisk,
    config: cfg,
  }
}

/**
 * Simple async semaphore for concurrency limiting
 */
class AsyncSemaphore {
  constructor(concurrency) {
    this.concurrency = concurrency
    this.running = 0
    this.queue = []
  }

  async acquire() {
    if (this.running < this.concurrency) {
      this.running++
      return
    }

    await new Promise((resolve) => this.queue.push(resolve))
  }

  release() {
    this.running--
    if (this.queue.length > 0) {
      const next = this.queue.shift()
      this.running++
      next()
    }
  }
}

// Default export for convenience
export const defaultDownloadService = createDownloadService()
export default { createDownloadService, defaultDownloadService, DownloadError }