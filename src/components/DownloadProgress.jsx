/**
 * DownloadProgress - Shows download progress bar with status text and actions.
 */

import { Loader2 } from 'lucide-react'
import './DownloadProgress.css'

export function DownloadProgress({ dl, onRetry, onCancel }) {
  if (!dl) return null

  const progress = dl.total > 0 ? (dl.done / dl.total) * 100 : 0

  return (
    <div className="download-progress">
      <progress className="progress-bar" value={dl.done} max={dl.total || 1} />
      <div className="progress-info">
        <div className="progress-status">
          {dl.running
            ? `${dl.stage || dl.current} (${dl.done}/${dl.total})`
            : dl.note || `${dl.cancelled ? 'Cancelled. ' : ''}${dl.done}/${dl.total} downloaded`}
        </div>
        <div className="progress-pct">{Math.round(progress)}%</div>
      </div>

      {dl.running && (
        <button className="cancel-btn" onClick={onCancel}>
          <Loader2 className="spin" size={14} strokeWidth={2} />
          Cancel
        </button>
      )}

      {!dl.running && dl.failed?.length > 0 && (
        <button className="retry-btn" onClick={onRetry}>
          Retry failed ({dl.failed.length})
        </button>
      )}
    </div>
  )
}