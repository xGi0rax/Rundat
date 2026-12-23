import { useState } from 'react'
import { buildRunPromptText } from '../domain/runPrompt.js'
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

// Pannello in fondo a Raggi X per copiare un prompt strutturato dell'ultima corsa.
function LatestRunPromptPanel({ analysis }) {
  const [status, setStatus] = useState('idle')
  const [previewText, setPreviewText] = useState('')
  const [showPreview, setShowPreview] = useState(false)

  const loadPrompt = async () => {
    let laps = []
    try {
      const payload = await fetchJson(`/api/activities/${analysis.latest.activityId}/splits`)
      if (payload?.status === 'success' && Array.isArray(payload.laps)) {
        laps = payload.laps
      }
    } catch {
      // Se gli split non sono disponibili, generiamo comunque il prompt con tutte le altre metriche.
    }
    const text = buildRunPromptText(analysis, laps)
    setPreviewText(text)
    return text
  }

  const handleCopy = async () => {
    setStatus('loading')
    try {
      const text = await loadPrompt()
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
    if (nextOpen && !previewText) {
      await loadPrompt()
    }
  }

  const buttonLabel = status === 'loading'
    ? 'Preparazione…'
    : status === 'copied'
      ? 'Testo copiato!'
      : status === 'error'
        ? 'Copia non riuscita'
        : 'Copia testo per prompt IA'

  return (
    <section className="panel ai-prompt-panel" aria-labelledby="ai-prompt-title">
      <div className="panel-heading ai-prompt-heading">
        <div>
          <p className="eyebrow">Prompt IA</p>
          <h2 id="ai-prompt-title">Analisi esterna con intelligenza artificiale</h2>
          <p>
            Genera un testo strutturato con tutti i dati dell’ultima corsa (metriche, zone cardiache,
            split per lap e confronti storici) pronto da incollare in un’IA.
          </p>
        </div>
        <div className="ai-prompt-actions">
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

      {showPreview && previewText && (
        <pre className="ai-prompt-preview">{previewText}</pre>
      )}
    </section>
  )
}

export default LatestRunPromptPanel
