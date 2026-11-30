/**
 * ModCard - Displays a single mod/search result with add/remove toggle.
 */

import { Plus, Minus, Heart } from 'lucide-react'
import './ModCard.css'

export function ModCard({ mod, selected, onToggle, onDetail, type }) {
  const isSelected = selected.some((s) => s.id === mod.id)
  const modType = type || 'mod'

  return (
    <article className={`mod-card ${isSelected ? 'selected' : ''}`} role="button" tabIndex={0} onClick={onToggle} onKeyDown={(e) => e.key === 'Enter' && onToggle()}>
      <div className="mod-card-header">
        <h3 className="mod-title">{mod.title}</h3>
        <span className="mod-type">{modType}</span>
      </div>
      {mod.icon && <img className="mod-icon" src={mod.icon} alt="" />}
      <div className="mod-actions">
        <button
          className={`toggle-btn ${isSelected ? 'selected' : ''}`}
          aria-label={isSelected ? 'Remove from pack' : 'Add to pack'}
          onClick={(e) => { e.stopPropagation(); onToggle() }}
        >
          {isSelected ? <Minus size={14} strokeWidth={2} /> : <Plus size={14} strokeWidth={2} />}
        </button>
        <button
          className="detail-btn"
          aria-label="View details"
          onClick={(e) => { e.stopPropagation(); onDetail(mod) }}
          title="View details"
        >
          <Heart size={14} strokeWidth={2} />
        </button>
      </div>
    </article>
  )
}