import { useState } from 'react'
import {
  buildRunPromptText,
  buildWeeklyRunsPromptText,
  currentWeekRunningActivities,
} from '../domain/runPrompt.js'
import { fetchJson } from '../services/api.js'

// Copia negli appunti con fallback per browser senza clipboard API disponibile.
async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

async function fetchActivityLaps(activityId) {
  try {
    const payload = await fetchJson(`/api/activities/${activityId}/splits`)
    if (payload?.status === 'success' && Array.isArray(payload.laps)) {
      return payload.laps
    }
  } catch {
    // Se gli split non sono disponibili, generiamo comunque il prompt con tutte le altre metriche.
  }
  return []
}

// Pannello in fondo a Raggi X per copiare un prompt strutturato dell'ultima corsa o settimana.
function LatestRunPromptPanel({ analysis, activities = [] }) {
  const [mode, setMode] = useState('latest')
  const [status, setStatus] = useState('idle')
  const [previews, setPreviews] = useState({})
  const [showPreview, setShowPreview] = useState(false)

  const loadPrompt = async (targetMode = mode) => {
    let text = ''
    if (targetMode === 'week') {
      const { activities: weekRuns } = currentWeekRunningActivities(activities)
      const splitEntries = await Promise.all(
        weekRuns.map(async (run) => [run.activityId, await fetchActivityLaps(run.activityId)]),
      )
      text = buildWeeklyRunsPromptText(activities, Object.fromEntries(splitEntries))
    } else {
      const laps = await fetchActivityLaps(analysis.latest.activityId)
      text = buildRunPromptText(analysis, laps)
    }
    setPreviews((current) => ({ ...current, [targetMode]: text }))
    return text
  }

  const handleModeChange = async (nextMode) => {
    setMode(nextMode)
    setStatus('idle')
    if (showPreview && !previews[nextMode]) {
      await loadPrompt(nextMode)
    }
  }

  const handleCopy = async () => {
    setStatus('loading')
    try {
      const text = await loadPrompt(mode)
      await copyText(text)
      setStatus('copied')
      window.setTimeout(() => setStatus('idle'), 2400)
    } catch {
      setStatus('error')
      window.setTimeout(() => setStatus('idle'), 3000)
    }
  }

  const handleTogglePreview = async () => {
    const nextOpen = !showPreview
    setShowPreview(nextOpen)
    if (nextOpen && !previews[mode]) {
      await loadPrompt(mode)
    }
  }

  const buttonLabel = status === 'loading'
    ? 'Preparazione…'
    : status === 'copied'
      ? 'Testo copiato!'
      : status === 'error'
        ? 'Copia non riuscita'
        : 'Copia testo per prompt IA'

  const activePreview = previews[mode] || ''

  return (
    <section className="panel ai-prompt-panel" aria-labelledby="ai-prompt-title">
      <div className="panel-heading ai-prompt-heading">
        <div>
          <p className="eyebrow">Prompt IA</p>
          <h2 id="ai-prompt-title">Analisi esterna con intelligenza artificiale</h2>
          <p>
            {mode === 'week'
              ? 'Genera il riepilogo di tutte le corse della settimana corrente (da lunedì a oggi), con zone e split disponibili.'
              : 'Genera il riepilogo dell’ultima corsa (metriche, zone cardiache, split per lap e confronti storici) pronto da incollare.'}
          </p>
        </div>
        <div className="ai-prompt-actions">
          <div className="splits-mode-switch" role="group" aria-label="Ambito del testo per prompt IA">
            <button
              type="button"
              className={mode === 'latest' ? 'active' : ''}
              aria-pressed={mode === 'latest'}
              onClick={() => handleModeChange('latest')}
            >
              Ultima corsa
            </button>
            <button
              type="button"
              className={mode === 'week' ? 'active' : ''}
              aria-pressed={mode === 'week'}
              onClick={() => handleModeChange('week')}
            >
              Ultima settimana
            </button>
          </div>
          <button
            type="button"
            className="sync-button ai-prompt-copy-button"
            onClick={handleCopy}
            disabled={status === 'loading'}
          >
            {buttonLabel}
          </button>
          <button
            type="button"
            className="ai-prompt-preview-toggle"
            aria-expanded={showPreview}
            onClick={handleTogglePreview}
          >
            {showPreview ? 'Nascondi anteprima' : 'Anteprima testo'}
          </button>
        </div>
      </div>

      {showPreview && activePreview && (
        <pre className="ai-prompt-preview">{activePreview}</pre>
      )}
    </section>
  )
}

export default LatestRunPromptPanel
