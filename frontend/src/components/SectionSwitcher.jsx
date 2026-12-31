// Segmented Control compatto stile app nativa con cursore scorrevole animato.
function SectionSwitcher({
  sectionAriaLabel,
  groupAriaLabel,
  options,
  value,
  onChange,
}) {
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )

  return (
    <section className="segmented-switcher" aria-label={sectionAriaLabel}>
      <div
        className="segmented-control"
        role="group"
        aria-label={groupAriaLabel}
        style={{
          '--segment-count': options.length,
          '--segment-index': activeIndex,
        }}
      >
        <span className="segmented-thumb" aria-hidden="true" />
        {options.map((option) => {
          const isActive = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              className={isActive ? 'segmented-option active' : 'segmented-option'}
              aria-pressed={isActive}
              onClick={() => onChange(option.value)}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default SectionSwitcher
