import { useState } from 'react'
import Analytics from './Analytics.jsx'
import SectionSwitcher from './SectionSwitcher.jsx'
import Trends from './Trends.jsx'

const runningOptions = [
  { value: 'analytics', label: 'Analisi' },
  { value: 'trends', label: 'Trend' },
]

function initialSection() {
  return window.location.hash === '#trends' || window.location.hash === '#corsa/trend'
    ? 'trends'
    : 'analytics'
}

function Running({ activities }) {
  const [section, setSection] = useState(initialSection)

  const selectSection = (nextSection) => {
    setSection(nextSection)
    window.history.replaceState(null, '', `#corsa/${nextSection === 'trends' ? 'trend' : 'analisi'}`)
  }

  return (
    <div className="sports-page">
      <SectionSwitcher
        eyebrow="Corsa"
        sectionAriaLabel="Seleziona la vista della corsa"
        groupAriaLabel="Vista della corsa"
        options={runningOptions}
        value={section}
        onChange={selectSection}
      />

      {section === 'trends' ? (
        <Trends activities={activities} />
      ) : (
        <Analytics activities={activities} />
      )}
    </div>
  )
}

export default Running
