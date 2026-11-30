import { useEffect, useRef } from 'react'
import { X, Loader2, RefreshCw, AlertTriangle, Info, Minus, Trash2 } from 'lucide-react'
import './PackPanel.css'

const PackPanel = ({
  open,
  selected,
  plan,
  dl,
  canExport,
  perfBusy,
  planBusy,
  note,
  addPerfMods,
  installToLauncher,
  exportZip,
  cancelDownload,
  onRetryFailed,
  clearSelection,
  removeFromSelection,
  copyLink,
  onClose,
  version,
  loader,
  ploader,
  isPlugin,
}) => {
  const ready = plan.filter((p) => p.file && !p.error)
  const broken = plan.filter((p) => p.error)
  const missingDeps = plan.filter((p) => p.error && p.error.includes('missing'))
  const incompatibleDeps = plan.filter((p) => p.error && p.error.includes('incompatible'))
  const unsupportedDeps = plan.filter((p) => p.error && p.error.includes('unsupported'))
  const sizeMB = (ready.reduce((n, p) => n + (p.file.size || 0), 0) / 1048576).toFixed(1)
  const count = ready.length
  const hasSelection = selected.length > 0
  const loaderLabel = isPlugin ? PLUGIN_NAMES[ploader || 'paper'] : LOADER_NAMES[loader || 'fabric']

  // Count dependency types
  const requiredCount = plan.filter((p) => p.root).length
  const optionalCount = plan.filter((p) => p.optIds && p.optIds.length > 0).length
  const incompatibleCount = plan.filter((p) => p.incompat && p.incompat.length > 0).length

  return (
    <aside
      className={`pack-panel ${open ? 'open' : ''}`}
      id="pack-panel"
      aria-label="My pack"
    >
      <div className="pack-panel-overlay" onClick={onClose} />

      <div className="pack-panel-inner">
        <div className="ahead">
          <h2>My pack</h2>
          <span className="badge big">{selected.length}</span>
          <button className="icon" aria-label="Close pack" onClick={onClose}>
            <X size={16} strokeWidth={2} />
          </button>
        </div>

        {/* Install plan summary */}
        {hasSelection && (
          <div className="plan-summary">
            <h3>Install Plan</h3>
            <div className="plan-row">
              <span className="label">Minecraft:</span>
              <span className="value">{version}</span>
            </div>
            <div className="plan-row">
              <span className="label">Loader:</span>
              <span className="value">{loaderLabel}</span>
            </div>
            <div className="plan-row">
              <span className="label">Selected:</span>
              <span className="value">{selected.length} mod(s)</span>
            </div>
            <div className="plan-row">
              <span className="label">Resolved:</span>
              <span className="value">{ready.length} file(s) · {sizeMB} MB</span>
            </div>
            {incompatibleCount > 0 && (
              <div className="plan-row warning">
                <span className="label">Conflicts:</span>
                <span className="value">{incompatibleCount} mod(s)</span>
              </div>
            )}
          </div>
        )}

        <button
          className="ghost wide"
          disabled={perfBusy}
          onClick={addPerfMods}
        >
          Add performance mods
        </button>

        {planBusy && (
          <p className="resolving" role="status" aria-live="polite"><Loader2 className="spin" size={16} /> Resolving dependencies…</p>
        )}

        {plan.length > 0 && (
          <>
            <h3>Dependency Groups</h3>
            <ul>
              {plan.map((p) => {
                const isRoot = p.root
                const isError = !!p.error
                const isDep = !isRoot
                const depType = p.error ? 'error' : isRoot ? 'root' : 'dependency'

                return (
                  <li key={p.id} className={`plan-item ${depType} ${isError ? 'bad' : ''}`}>
                    <div className="item-header">
                      <div className="item-info">
                        <b>{p.title}</b>
                        <span className="item-type">{depType}</span>
                        {p.error && (
                          <span className="item-error">{p.error}</span>
                        )}
                        {!p.error && (
                          <small>
                            {isRoot
                              ? p.file?.filename || 'Root mod'
                              : 'Dependency of ' + [...(p.requiredBy || [])].join(', ')}
                          </small>
                        )}
                      </div>
                      <div className="item-actions">
                        {isRoot && (
                          <button
                            className="icon remove-one"
                            aria-label={`Remove ${p.title}`}
                            onClick={() => removeFromSelection(p.id)}
                            title="Remove this mod"
                          >
                            <Minus size={14} strokeWidth={2} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Optional and incompatible dependency details */}
                    {(p.optIds && p.optIds.length > 0) && (
                      <div className="optional-deps">
                        <small className="optional-label">Optional deps:</small>
                        {p.optIds.map((oid) => (
                          <span key={oid} className="optional-chip">{oid}</span>
                        ))}
                      </div>
                    )}
                    {(p.incompat && p.incompat.length > 0) && (
                      <div className="incompat-deps">
                        <small className="incompat-label">Incompatible with:</small>
                        {p.incompat.map((iid) => (
                          <span key={iid} className="incompat-chip">{iid}</span>
                        ))}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>

            {/* Separate warning categories */}
            {missingDeps.length > 0 && (
              <div className="warning-category missing">
                <AlertTriangle size={16} strokeWidth={2} />
                <strong>Missing required dependencies ({missingDeps.length}):</strong>
                <ul>
                  {missingDeps.map((p) => (
                    <li key={p.id}>{p.title}: {p.error}</li>
                  ))}
                </ul>
              </div>
            )}
            {incompatibleDeps.length > 0 && (
              <div className="warning-category incompatible">
                <AlertTriangle size={16} strokeWidth={2} />
                <strong>Incompatible dependencies ({incompatibleDeps.length}):</strong>
                <ul>
                  {incompatibleDeps.map((p) => (
                    <li key={p.id}>{p.title}: {p.error}</li>
                  ))}
                </ul>
              </div>
            )}
            {unsupportedDeps.length > 0 && (
              <div className="warning-category unsupported">
                <AlertTriangle size={16} strokeWidth={2} />
                <strong>Unsupported versions ({unsupportedDeps.length}):</strong>
                <ul>
                  {unsupportedDeps.map((p) => (
                    <li key={p.id}>{p.title}: {p.error}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {!hasSelection && (
          <p className="empty">Add mods to start your pack.</p>
        )}

        <div className={`status ${broken.length ? 'bad' : ready.length ? 'ok' : ''}`}>
          {broken.length
            ? `Issues: ${broken.length} mod(s) cannot be resolved.`
            : ready.length
              ? 'All dependencies resolved.'
              : 'Nothing to check yet.'}
        </div>

        <div className="size-summary">
          {count} files · {sizeMB} MB
        </div>

        {dl && (
          <div className="dl">
            <progress value={dl.done} max={dl.total || 1} />
            <small>
              {dl.running
                ? `${dl.stage || dl.current} (${dl.done}/${dl.total})`
                : dl.note || `${dl.cancelled ? 'Cancelled. ' : ''}${dl.done}/${dl.total} downloaded`}
            </small>
            {dl.failed?.length && !dl.running && (
              <button className="ghost wide" onClick={onRetryFailed}>
                Retry failed
              </button>
            )}
          </div>
        )}

        {dl?.running ? (
          <button className="wide" onClick={cancelDownload}>
            Cancel download
          </button>
        ) : (
          <>
            {typeof installToLauncher === 'function' && (
              <button
                className="primary wide"
                disabled={!canExport}
                onClick={installToLauncher}
                style={{ marginBottom: '8px' }}
              >
                Install directly to Launcher
              </button>
            )}
            <button className="wide" disabled={!canExport} onClick={exportZip}>
              Download ZIP
            </button>
          </>
        )}

        {hasSelection && (
          <button className="ghost wide danger" onClick={clearSelection}>
            <Trash2 size={14} strokeWidth={2} />
            Clear all ({selected.length})
          </button>
        )}

        {hasSelection && <button className="ghost wide" onClick={copyLink}>Copy share link</button>}

        {note && <p className="small" role="status">{note}</p>}
      </div>
    </aside>
  );
};

export default PackPanel;

// Loader and type names - duplicated here to avoid circular import issues
const LOADER_NAMES = { fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt' }
const PLUGIN_NAMES = { paper: 'Paper', purpur: 'Purpur', spigot: 'Spigot', folia: 'Folia' }