import Cycling from './Cycling.jsx'
import Dashboard from './Dashboard.jsx'
import SectionSwitcher from './SectionSwitcher.jsx'

const sportOptions = [
  { value: 'running', label: 'Corsa' },
  { value: 'cycling', label: 'Bici' },
]

// Pagina Raggi X con selettore tra Corsa e Bici.
function Sports({
  sport,
  onSportChange,
  runningActivities,
  cyclingActivities,
}) {
  return (
    <div className="sports-page">
      <SectionSwitcher
        sectionAriaLabel="Seleziona la disciplina"
        groupAriaLabel="Disciplina visualizzata"
        options={sportOptions}
        value={sport}
        onChange={onSportChange}
      />

      <div key={sport} className="view-transition">
        {sport === 'cycling' ? (
          <Cycling activities={cyclingActivities} />
        ) : (
          <Dashboard activities={runningActivities} />
        )}
      </div>
    </div>
  )
}

export default Sports
