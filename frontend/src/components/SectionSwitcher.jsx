// Selettore di sezione condiviso tra le viste con sotto-schede (Raggi X e Corsa).
function SectionSwitcher({
  eyebrow,
  title = 'Scegli quali dati visualizzare',
  sectionAriaLabel,
  groupAriaLabel,
  options,
  value,
  onChange,
}) {
  return (
    <section className="sport-switcher" aria-label={sectionAriaLabel}>
      <div className="sport-switcher-copy">
        <span>{eyebrow}</span>
        <strong>{title}</strong>
      </div>
      <div className="sport-switcher-options" role="group" aria-label={groupAriaLabel}>
        {options.map((option) => {
          const isActive = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              className={isActive ? 'sport-switcher-button active' : 'sport-switcher-button'}
              aria-pressed={isActive}
              onClick={() => onChange(option.value)}
            >
              <span>{option.label}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default SectionSwitcher
