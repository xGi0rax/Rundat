import { useState } from 'react'
import InfoModal from './InfoModal.jsx'
import {
  normalizePeriod,
  PERIOD_UNITS,
  periodAmountLimit,
  periodRange,
} from '../domain/periods.js'
import { formatDate } from '../utils/formatters.js'

function quickPresets(maxYears) {
  return [
    { key: '1w', label: '1S', value: { amount: 1, unit: 'week' } },
    { key: '1m', label: '1M', value: { amount: 1, unit: 'month' } },
    { key: '3m', label: '3M', value: { amount: 3, unit: 'month' } },
    { key: '6m', label: '6M', value: { amount: 6, unit: 'month' } },
    { key: '1y', label: '1A', value: { amount: 1, unit: 'year' } },
    ...(maxYears > 1
      ? [{ key: 'all', label: 'Tutto', value: { amount: maxYears, unit: 'year' } }]
      : []),
  ]
}

// Selettore di periodo compatto con chip rapidi a un tap e bottom sheet per opzioni personalizzate.
function PeriodPicker({
  value,
  onChange,
  activities,
  idPrefix,
  className = '',
  dateRange,
  referenceDate,
  onPrevious,
  onNext,
  canGoNext = true,
  alignmentControl,
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const periodEnd = referenceDate ?? new Date()
  const normalized = normalizePeriod(value, activities, periodEnd)
  const maxYears = periodAmountLimit('year', activities, periodEnd)
  const limit = periodAmountLimit(normalized.unit, activities, periodEnd)
  const visibleRange = dateRange ?? periodRange(normalized, 0, periodEnd)
  const presets = quickPresets(maxYears)
  const isCustomActive = !presets.some(
    (preset) => preset.value.unit === normalized.unit && preset.value.amount === normalized.amount,
  )

  return (
    <div className={`period-picker-modern ${className}`.trim()}>
      <div className="period-chips-row" role="group" aria-label="Intervalli rapidi">
        {presets.map((preset) => {
          const active = preset.value.unit === normalized.unit
            && preset.value.amount === normalized.amount
          return (
            <button
              key={preset.key}
              type="button"
              className={active ? 'period-chip active' : 'period-chip'}
              aria-pressed={active}
              onClick={() => onChange(preset.value)}
            >
              {preset.label}
            </button>
          )
        })}
        <button
          type="button"
          className={`period-chip period-chip-custom${isCustomActive ? ' active' : ''}`}
          aria-expanded={sheetOpen}
          onClick={() => setSheetOpen(true)}
          title="Personalizza intervallo"
          aria-label="Personalizza intervallo"
        >
          <svg
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M3 5h12M3 9h12M3 13h12" />
            <circle cx="6.5" cy="5" r="1.5" fill="var(--surface)" />
            <circle cx="11.5" cy="9" r="1.5" fill="var(--surface)" />
            <circle cx="7.5" cy="13" r="1.5" fill="var(--surface)" />
          </svg>
          {alignmentControl?.checked && (
            <span className="period-chip-dot" aria-hidden="true" />
          )}
        </button>
      </div>

      <output className="period-range-bar" aria-live="polite">
        {onPrevious && (
          <button
            type="button"
            className="period-range-arrow"
            onClick={onPrevious}
            aria-label="Mostra il periodo precedente"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 3.5 5.5 8 10 12.5" />
            </svg>
          </button>
        )}
        <button
          type="button"
          className="period-range-text"
          onClick={() => setSheetOpen(true)}
          title="Tocca per personalizzare l’intervallo"
        >
          <strong>{formatDate(visibleRange.start)} – {formatDate(visibleRange.end)}</strong>
        </button>
        {onNext && (
          <button
            type="button"
            className="period-range-arrow"
            onClick={onNext}
            disabled={!canGoNext}
            aria-label="Mostra il periodo successivo"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 3.5 10.5 8 6 12.5" />
            </svg>
          </button>
        )}
      </output>

      {sheetOpen && (
        <InfoModal
          eyebrow="Intervallo"
          title="Personalizza periodo"
          titleId={`${idPrefix}-sheet-title`}
          className="period-sheet-modal"
          onClose={() => setSheetOpen(false)}
        >
          <div className="period-sheet-body">
            <div className="period-sheet-fields">
              <label htmlFor={`${idPrefix}-amount`}>
                <span>Quantità</span>
                <select
                  id={`${idPrefix}-amount`}
                  value={normalized.amount}
                  onChange={(event) => onChange({
                    ...normalized,
                    amount: Number(event.target.value),
                  })}
                >
                  {Array.from({ length: limit }, (_value, index) => index + 1).map((amount) => (
                    <option key={amount} value={amount}>{amount}</option>
                  ))}
                </select>
              </label>
              <label htmlFor={`${idPrefix}-unit`}>
                <span>Unità</span>
                <select
                  id={`${idPrefix}-unit`}
                  value={normalized.unit}
                  onChange={(event) => {
                    const unit = event.target.value
                    onChange({
                      unit,
                      amount: Math.min(
                        normalized.amount,
                        periodAmountLimit(unit, activities, periodEnd),
                      ),
                    })
                  }}
                >
                  {PERIOD_UNITS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {normalized.amount === 1 ? option.singular : option.plural}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {alignmentControl && (
              <label className="app-toggle-row period-sheet-alignment">
                <span>{alignmentControl.label}</span>
                <input
                  type="checkbox"
                  className="app-toggle-input"
                  checked={alignmentControl.checked}
                  onChange={(event) => alignmentControl.onChange(event.target.checked)}
                />
                <span className="app-toggle-track" aria-hidden="true">
                  <span className="app-toggle-thumb" />
                </span>
              </label>
            )}

            <div className="period-sheet-preview">
              <span>Periodo selezionato</span>
              <strong>{formatDate(visibleRange.start)} – {formatDate(visibleRange.end)}</strong>
            </div>

            <button
              type="button"
              className="period-sheet-done"
              onClick={() => setSheetOpen(false)}
            >
              Fatto
            </button>
          </div>
        </InfoModal>
      )}
    </div>
  )
}

export default PeriodPicker
