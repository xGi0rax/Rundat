import { useMemo } from 'react'
import {
  DistanceEffortScatter,
  EffortScatter,
  ExpectedPaceDeviationChart,
} from './EffortCharts.jsx'
import HeartRateZonePanel from './HeartRateZonePanel.jsx'
import { ComparisonChart, InsightCard } from './InsightCards.jsx'
import LatestActivitySplits from './LatestActivitySplits.jsx'
import LatestRunPromptPanel from './LatestRunPromptPanel.jsx'
import LatestActivityRoute from './LatestRunRoute.jsx'
import {
  formatAnalyzedPeriod,
  formatDate,
  formatDistance,
  formatDuration,
  formatHeartRate,
  formatPaceDecimal,
  formatRelativeDate,
} from '../utils/formatters.js'
import {
  analyzeDashboard,
  distanceKm,
  paceMinutes,
} from '../domain/dashboardAnalysis.js'

// Riepilogo sintetico dell'ultima corsa.
function LatestRunSummary({ activity }) {
  const pace = paceMinutes(activity)
  return (
    <section
      className="latest-run-summary latest-running-summary"
      aria-label="Dati dell’ultima corsa"
    >
      <div className="latest-run-identity">
        <span>Ultima attività analizzata</span>
        <strong>
          {formatDate(activity.startTimeLocal, 'long')} - {formatRelativeDate(activity.startTimeLocal)}
        </strong>
      </div>
      <div>
        <span>Distanza</span>
        <strong>{formatDistance(distanceKm(activity))}</strong>
      </div>
      <div>
        <span>Tempo</span>
        <strong>{formatDuration(activity.duration)}</strong>
      </div>
      <div>
        <span>Passo medio</span>
        <strong>{pace ? `${formatPaceDecimal(pace)} /km` : '—'}</strong>
      </div>
      <div>
        <span>FC media</span>
        <strong>{formatHeartRate(activity.averageHR)}</strong>
      </div>
    </section>
  )
}

// Pagina Raggi X (Corsa): analisi dettagliata dell'ultima corsa e confronti storici.
function Dashboard({ activities }) {
  const analysis = useMemo(() => analyzeDashboard(activities), [activities])

  if (!analysis) {
    return (
      <div className="page-stack">
        <section className="page-heading compact-heading">
          <div>
            <p className="eyebrow">Corsa</p>
            <h1>Nessuna corsa disponibile.</h1>
            <p>Sincronizza Garmin dalla dashboard generale per importare le attività.</p>
          </div>
        </section>
      </div>
    )
  }

  const paceAxisFormatter = (seconds) => formatPaceDecimal(seconds / 60)
  const paceFormatter = (seconds) => `${formatPaceDecimal(seconds / 60)} /km`
  const latestPaceSeconds = analysis.latestPace ? analysis.latestPace * 60 : null
  const referencePaceAtHr = analysis.heartRateReferencePace
    ? analysis.heartRateReferencePace * 60
    : null
  const referencePaceAtDistance = analysis.distanceReferencePace
    ? analysis.distanceReferencePace * 60
    : null
  const expectedPaceSeconds = analysis.expectedPace ? analysis.expectedPace * 60 : null
  const percentileValue = analysis.performancePercentile != null
    ? Math.round(analysis.performancePercentile)
    : null
  const exceptionalityValue = analysis.exceptionality
  const exceptionalityProgress = exceptionalityValue == null
    ? 50
    : ((Math.max(-3, Math.min(3, exceptionalityValue)) + 3) / 6) * 100
  const exceptionalityLabel = exceptionalityValue == null
    ? 'Non calcolabile'
    : exceptionalityValue >= 1.5
      ? 'Prestazione eccezionalmente positiva'
      : exceptionalityValue >= 0.5
        ? 'Sopra le attese'
        : exceptionalityValue <= -1.5
          ? 'Prestazione insolitamente debole'
          : exceptionalityValue <= -0.5
            ? 'Sotto le attese'
            : 'Prestazione nella norma'
  const loadRatio = analysis.latestLoad != null && analysis.loadReference
    ? analysis.latestLoad / analysis.loadReference
    : null
  const fatigueLabel = analysis.fatigueRatio == null
    ? 'Contesto non disponibile'
    : analysis.fatigueRatio >= 1.5
      ? 'Carico recente elevato'
      : analysis.fatigueRatio >= 0.8
        ? 'Carico recente abituale'
        : 'Carico recente ridotto'
  const regularityValue = analysis.regularityDifferenceSeconds
  const regularityLabel = regularityValue == null
    ? 'Non calcolabile'
    : Math.abs(regularityValue) < 5
      ? 'Molto vicina al passo abituale'
      : `${Math.abs(Math.round(regularityValue))} s/km ${
          regularityValue < 0 ? 'più veloce' : 'più lenta'
        } della mediana`
  const analyzedPeriod = formatAnalyzedPeriod(analysis)

  return (
    <div className="page-stack">
      <section className="page-heading latest-analysis-heading running-heading">
        <div>
          <p className="eyebrow">Corsa</p>
          <h1>Dentro l'ultima corsa.</h1>
        </div>
      </section>

      <section className="latest-activity-overview" aria-label="Ultima corsa e percorso">
        <LatestRunSummary activity={analysis.latest} />
        <LatestActivityRoute
          activityId={analysis.latest.activityId}
          sport="running"
        />
      </section>

      <LatestActivitySplits
        activityId={analysis.latest.activityId}
        activityLabel="corsa"
        sport="running"
      />

      <HeartRateZonePanel
        latest={analysis.latest}
        historical={analysis.historical}
        activityLabel="corsa"
        titleId="running-heart-rate-zone-title"
      />

      <section className="comparison-grid" aria-label="Confronti dell’ultima corsa">
        <ComparisonChart
          eyebrow="Efficienza cardiaca"
          title="FC a passo simile"
          description="Battiti medi rispetto alle corse effettuate entro il ±5% dello stesso passo."
          meaning="Verifica se, correndo all’incirca alla stessa velocità, il cuore ha lavorato mediamente più o meno rispetto alle tue corse precedenti."
          calculation="Partiamo dal passo dell’ultima corsa, selezioniamo le attività precedenti con un passo entro il ±5% e calcoliamo la mediana della loro FC media. La mediana riduce l’influenza di giornate anomale."
          interpretation="Una FC reale inferiore alla mediana viene indicata come “Meglio” perché hai sostenuto un passo simile con un costo cardiaco medio minore; una FC superiore viene indicata come “Peggio”."
          caveat="Il filtro rende simile il passo, ma non controlla distanza, temperatura, vento, percorso, fatica accumulata o precisione del sensore."
          latestValue={analysis.latestHr}
          referenceValue={analysis.paceReferenceHr}
          sampleCount={analysis.samePace.length}
          formatter={(value) => `${Math.round(value)} bpm`}
          axisFormatter={(value) => Math.round(value)}
          deltaFormatter={(difference) => (
            Math.round(difference) === 0
              ? 'Stessa FC della mediana'
              : `${Math.abs(Math.round(difference))} bpm ${difference < 0 ? 'in meno' : 'in più'}`
          )}
          detail=""
          rangeLabel={analysis.latestPace
            ? `${formatPaceDecimal(analysis.latestPace * 0.95)} – ${formatPaceDecimal(analysis.latestPace * 1.05)} /km`
            : 'non disponibile'}
          periodLabel={analyzedPeriod}
        />
        <ComparisonChart
          eyebrow="Velocità a pari sforzo"
          title="Passo a FC simile"
          description="Passo medio rispetto alle corse effettuate entro ±5 bpm dalla stessa FC."
          meaning="Verifica se, mantenendo un impegno cardiaco medio simile, sei riuscito a correre più velocemente o più lentamente del tuo riferimento personale."
          calculation="Selezioniamo le corse precedenti con FC media entro ±5 bpm da quella dell’ultima attività e usiamo la mediana del loro passo come riferimento."
          interpretation="Un passo reale più basso, quindi più veloce, viene indicato come “Meglio”; un passo più alto viene indicato come “Peggio”."
          caveat="A parità di FC, distanza, pendenza, clima, stanchezza e tipo di allenamento possono cambiare sensibilmente il passo."
          latestValue={latestPaceSeconds}
          referenceValue={referencePaceAtHr}
          sampleCount={analysis.sameHeartRate.length}
          formatter={paceFormatter}
          axisFormatter={paceAxisFormatter}
          deltaFormatter={(difference) => (
            Math.round(difference) === 0
              ? 'Stesso passo della mediana'
              : `${Math.abs(Math.round(difference))} s/km ${difference < 0 ? 'più veloce' : 'più lento'}`
          )}
          detail=""
          rangeLabel={analysis.latestHr
            ? `${Math.max(0, Math.round(analysis.latestHr - 5))} – ${Math.round(analysis.latestHr + 5)} bpm`
            : 'non disponibile'}
          periodLabel={analyzedPeriod}
        />
        <ComparisonChart
          eyebrow="Prestazione sulla distanza"
          title="Passo a distanza simile"
          description="Passo medio rispetto alle corse entro il ±10% della stessa distanza."
          meaning="Confronta la velocità dell’ultima corsa con quella normalmente ottenuta su distanze paragonabili."
          calculation="Selezioniamo le attività la cui distanza differisce al massimo del 10% da quella attuale e calcoliamo la mediana del loro passo medio."
          interpretation="Un passo inferiore alla mediana significa meno secondi per chilometro e viene indicato come “Meglio”; un passo superiore viene indicato come “Peggio”."
          caveat="Il confronto uniforma la distanza, ma non distingue allenamenti facili, gare, ripetute, percorsi diversi o condizioni ambientali."
          latestValue={latestPaceSeconds}
          referenceValue={referencePaceAtDistance}
          sampleCount={analysis.sameDistance.length}
          formatter={paceFormatter}
          axisFormatter={paceAxisFormatter}
          deltaFormatter={(difference) => (
            Math.round(difference) === 0
              ? 'Stesso passo della mediana'
              : `${Math.abs(Math.round(difference))} s/km ${difference < 0 ? 'più veloce' : 'più lento'}`
          )}
          detail={`Distanza di riferimento: ${formatDistance(analysis.latestDistance)}.`}
          rangeLabel={analysis.latestDistance
            ? `${formatDistance(analysis.latestDistance * 0.9)} – ${formatDistance(analysis.latestDistance * 1.1)}`
            : 'non disponibile'}
          periodLabel={analyzedPeriod}
        />
        <ComparisonChart
          eyebrow="Efficienza aerobica"
          title="Velocità per battito"
          description="Rapporto tra velocità e FC rispetto alle corse con dati cardiaci disponibili."
          meaning="Stima quanta velocità produci per ogni battito medio: a parità di condizioni, più velocità con meno battiti suggerisce una migliore efficienza aerobica."
          calculation="Per ogni corsa dividiamo la velocità media in km/h per la FC media e moltiplichiamo per 100. Il riferimento è la mediana di tutte le corse storiche con entrambi i dati."
          interpretation="Un indice superiore alla mediana viene indicato come “Meglio” perché rappresenta più velocità per battito; un indice inferiore viene indicato come “Peggio”."
          caveat="È un indice semplificato: non corregge per dislivello, vento, caldo, deriva cardiaca o differenze nella durata."
          latestValue={analysis.latestEfficiency}
          referenceValue={analysis.efficiencyReference}
          sampleCount={analysis.efficiencyRuns.length}
          formatter={(value) => value.toLocaleString('it-IT', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
          axisFormatter={(value) => Number(value).toFixed(1)}
          lowerIsBetter={false}
          deltaFormatter={(difference) => (
            Math.abs(difference) < 0.005
              ? 'Stessa efficienza della mediana'
              : `${Math.abs(difference).toLocaleString('it-IT', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })} punti ${difference > 0 ? 'in più' : 'in meno'}`
          )}
          detail=""
          rangeLabel="tutte le corse con passo e frequenza cardiaca validi"
          periodLabel={analyzedPeriod}
        />
      </section>

      <section className="analysis-section-heading">
        <p className="eyebrow">Prestazione attesa</p>
        <h2>Quanto ho fatto meglio o peggio del previsto</h2>
        <p>
          I valori attesi sono stimati dallo storico considerando contemporaneamente
          distanza, passo e frequenza cardiaca.
        </p>
      </section>

      <section className="comparison-grid" aria-label="Prestazione attesa e riferimenti">
        <ComparisonChart
          eyebrow="Modello cardiaco"
          title="Battiti attesi vs reali"
          description="FC prevista a partire dal passo e dalla distanza dell’ultima corsa."
          meaning="Verifica se l’ultima corsa ha richiesto più o meno battiti di quanti il tuo storico personale farebbe prevedere a quel passo e su quella distanza."
          calculation="Usiamo le corse precedenti, preferibilmente degli ultimi 12 mesi, per costruire una regressione che apprende la relazione tra passo, distanza e FC media. Inserendo passo e distanza dell’ultima corsa otteniamo la FC attesa, che viene poi confrontata con la FC realmente registrata."
          interpretation="Se la FC reale è inferiore alla FC attesa, il risultato è “Meglio”: hai sostenuto quella combinazione di passo e distanza con meno battiti del previsto. Se è superiore, il risultato è “Peggio”."
          caveat="È una previsione statistica personale, non un valore medico. Non considera dislivello, temperatura, vento, sonno, stress, recupero o possibili errori del sensore."
          latestValue={analysis.latestHr}
          referenceValue={analysis.expectedHeartRate}
          sampleCount={analysis.heartRateModel?.count ?? 0}
          formatter={(value) => `${Math.round(value)} bpm`}
          axisFormatter={(value) => Math.round(value)}
          referenceLabel="FC attesa"
          deltaFormatter={(difference) => (
            Math.round(difference) === 0
              ? 'FC esattamente in linea'
              : `${Math.abs(Math.round(difference))} bpm ${
                difference < 0 ? 'sotto le attese' : 'sopra le attese'
              }`
          )}
          detail="Meno battiti del previsto è un segnale positivo."
          periodLabel={analyzedPeriod}
        />
        <ComparisonChart
          eyebrow="Modello prestativo"
          title="Passo atteso vs reale"
          description="Passo previsto a partire dalla FC e dalla distanza dell’ultima corsa."
          meaning="Verifica se, dato lo sforzo cardiaco medio e la distanza percorsa, hai corso più velocemente o più lentamente di quanto previsto dal tuo storico."
          calculation="Una regressione apprende dalle corse precedenti la relazione tra FC media, distanza e passo. Inserendo FC e distanza dell’ultima corsa otteniamo un passo atteso, poi confrontato con il passo reale."
          interpretation="Se il passo reale contiene meno secondi per chilometro del passo atteso, il risultato è “Meglio”; se ne contiene di più, è “Peggio”."
          caveat="La previsione non distingue il tipo di allenamento e non considera dislivello, superficie, clima, vento o stato di recupero."
          latestValue={latestPaceSeconds}
          referenceValue={expectedPaceSeconds}
          sampleCount={analysis.paceModel?.count ?? 0}
          formatter={paceFormatter}
          axisFormatter={paceAxisFormatter}
          referenceLabel="Passo atteso"
          deltaFormatter={(difference) => (
            Math.round(difference) === 0
              ? 'Passo esattamente in linea'
              : `${Math.abs(Math.round(difference))} s/km ${
                difference < 0 ? 'più veloce del previsto' : 'più lento del previsto'
              }`
          )}
          detail="Il modello controlla anche la distanza percorsa."
          periodLabel={analyzedPeriod}
        />
        <ComparisonChart
          eyebrow="Costo cardiaco"
          title="Battiti stimati per chilometro"
          description="Battiti complessivi stimati necessari per percorrere un chilometro."
          meaning="Stima il numero complessivo di battiti impiegati per coprire un chilometro, combinando intensità cardiaca e tempo necessario."
          calculation="Moltiplichiamo la FC media per i minuti di attività e dividiamo per i chilometri percorsi. Il riferimento è la mediana dello stesso indice nelle corse entro il ±10% della distanza."
          interpretation="Un costo inferiore viene indicato come “Meglio” perché hai percorso ogni chilometro con meno battiti stimati; un costo superiore viene indicato come “Peggio”."
          caveat="È una stima basata sulla FC media, non sul tracciato battito per battito, e risente di percorso, clima, fatica e accuratezza del sensore."
          latestValue={analysis.latestCardiacCost}
          referenceValue={analysis.cardiacCostReference}
          sampleCount={analysis.comparableCardiacCosts.length}
          formatter={(value) => `${Math.round(value).toLocaleString('it-IT')} battiti/km`}
          axisFormatter={(value) => Math.round(value).toLocaleString('it-IT')}
          deltaFormatter={(difference) => (
            `${Math.abs(Math.round(difference)).toLocaleString('it-IT')} battiti/km ${
              difference < 0 ? 'in meno' : 'in più'
            }`
          )}
          detail="Il confronto usa corse di distanza simile."
          periodLabel={analyzedPeriod}
        />
      </section>

      <section className="analysis-section-heading">
        <p className="eyebrow">Contesto</p>
        <h2>Qualità, carico e regolarità</h2>
        <p>Indicatori sintetici per leggere la prestazione oltre il semplice passo medio.</p>
      </section>

      <section className="insight-grid" aria-label="Indicatori avanzati dell’ultima corsa">
        <InsightCard
          eyebrow="Percentile"
          title="Posizione tra le corse simili"
          value={percentileValue == null ? '—' : `${percentileValue}° percentile`}
          description={percentileValue == null
            ? 'Non ci sono abbastanza corse comparabili.'
            : `Prestazione migliore del ${percentileValue}% del campione.`}
          progress={percentileValue ?? 0}
          progressLabel={analysis.percentileBasis}
          meta={`${analysis.sameDistance.length} corse simili`}
          periodLabel={analyzedPeriod}
          information={{
            meaning: 'Indica la posizione dell’ultima corsa rispetto alle attività percorse su una distanza simile. Il 90° percentile significa che il risultato supera il 90% del campione.',
            calculation: 'Selezioniamo le corse entro il ±10% della distanza. Con almeno tre valori completi ordiniamo il campione per efficienza aerobica; altrimenti lo ordiniamo per passo. Il percentile è la quota di corse che l’ultima attività ha eguagliato o superato.',
            interpretation: 'Un percentile alto indica una prestazione relativamente forte, ma la solidità aumenta con il numero di corse comparabili.',
            caveat: 'Il percentile descrive soltanto il campione personale disponibile e può cambiare molto quando le corse comparabili sono poche o svolte con obiettivi differenti.',
          }}
        />
        <InsightCard
          eyebrow="Eccezionalità"
          title="Scostamento dalle attese"
          value={exceptionalityValue == null
            ? '—'
            : `${exceptionalityValue >= 0 ? '+' : ''}${exceptionalityValue.toLocaleString('it-IT', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })} σ`}
          description={exceptionalityLabel}
          progress={exceptionalityProgress}
          progressLabel="Da −3σ a +3σ"
          meta="0σ rappresenta una corsa normale"
          periodLabel={analyzedPeriod}
          centered
          information={{
            meaning: 'Misura quanto la prestazione si discosta da ciò che il tuo storico avrebbe fatto prevedere per quella distanza, quel passo e quella frequenza cardiaca.',
            calculation: 'I due modelli stimano FC attesa da passo e distanza, e passo atteso da FC e distanza. Trasformiamo entrambi gli scarti in unità dell’errore tipico del rispettivo modello e ne calcoliamo la media, espressa in deviazioni standard (σ).',
            interpretation: 'Valori positivi indicano una corsa sopra le attese, valori negativi sotto le attese; tra −0,5σ e +0,5σ la prestazione è sostanzialmente normale.',
            caveat: 'Con poco storico o condizioni insolite lo scostamento può aumentare senza rappresentare un vero cambiamento di forma. Il dislivello non entra nel modello.',
          }}
        />
        <InsightCard
          eyebrow="Carico attività"
          title="Impatto della singola corsa"
          value={analysis.latestLoad == null
            ? '—'
            : `${analysis.latestLoad.toLocaleString('it-IT', {
              maximumFractionDigits: 1,
            })} punti`}
          description={loadRatio == null
            ? 'Servono durata e frequenza cardiaca valide.'
            : `${Math.abs((loadRatio - 1) * 100).toLocaleString('it-IT', {
              maximumFractionDigits: 0,
            })}% ${loadRatio >= 1 ? 'sopra' : 'sotto'} il carico mediano.`}
          progress={loadRatio == null ? 0 : Math.min(100, loadRatio * 50)}
          progressLabel="Carico relativo alla tua mediana"
          meta={analysis.loadReference == null
            ? undefined
            : `Mediana ${analysis.loadReference.toLocaleString('it-IT', {
              maximumFractionDigits: 1,
            })}`}
          periodLabel={analyzedPeriod}
          information={{
            meaning: 'Stima l’impatto cardiovascolare della singola attività combinando durata e intensità media.',
            calculation: 'Moltiplichiamo i minuti di corsa per il quadrato del rapporto tra FC media e massima FC osservata nel tuo storico. Il risultato viene poi confrontato con la mediana delle tue attività.',
            interpretation: 'Più punti indicano una seduta relativamente più impegnativa, non necessariamente migliore. È una stima interna e non coincide con il Training Effect Garmin.',
            caveat: 'La massima FC osservata può non coincidere con la tua vera FC massima. Il calcolo non include zone individuali, recupero, carico muscolare o percezione dello sforzo.',
          }}
        />
        <InsightCard
          eyebrow="Fatica"
          title="Carico nei 7 giorni precedenti"
          value={formatDistance(analysis.recent7Distance)}
          description={fatigueLabel}
          progress={analysis.fatigueRatio == null
            ? 0
            : Math.min(100, analysis.fatigueRatio * 50)}
          progressLabel="Rispetto alla media settimanale delle 4 settimane"
          meta={`Riferimento ${formatDistance(analysis.weeklyDistanceBaseline)}`}
          periodLabel="Ultimi 7 / 28 giorni"
          information={{
            meaning: 'Descrive il volume di corsa accumulato prima dell’ultima attività, utile per contestualizzare una prestazione svolta con più o meno carico recente.',
            calculation: 'Sommiamo i chilometri dei 7 giorni precedenti e li confrontiamo con la distanza dei 28 giorni precedenti divisa per quattro.',
            interpretation: 'Un valore elevato segnala più volume del solito e una possibile maggiore fatica, ma considera soltanto i chilometri, non recupero, sonno o intensità.',
            caveat: 'Non è una diagnosi di affaticamento: una settimana con pochi chilometri ma lavori molto intensi può comunque essere impegnativa.',
          }}
        />
        <InsightCard
          eyebrow="Regolarità"
          title="Vicinanza al passo abituale"
          value={regularityValue == null ? '—' : regularityLabel}
          description={analysis.paceVariability == null
            ? 'Servono più corse della stessa distanza.'
            : `La variabilità storica del passo è ${analysis.paceVariability.toLocaleString('it-IT', {
              maximumFractionDigits: 1,
            })}%.`}
          progress={analysis.paceVariability == null
            ? 0
            : Math.min(100, (analysis.paceVariability / 15) * 100)}
          progressLabel="Variabilità del passo: più bassa è più regolare"
          meta={`${analysis.regularitySampleCount} corse confrontate`}
          periodLabel={analyzedPeriod}
          information={{
            meaning: 'Mostra quanto il passo dell’ultima corsa è vicino al tuo passo abituale sulle distanze comparabili.',
            calculation: 'Confrontiamo il passo con la mediana delle corse entro il ±10% della distanza e calcoliamo anche la variabilità storica come deviazione standard divisa per passo medio.',
            interpretation: 'Essere vicini alla mediana indica regolarità; essere lontani può rappresentare sia una giornata eccezionale sia una corsa volutamente più facile.',
            caveat: 'La regolarità non è sempre l’obiettivo: allenamenti lenti, progressivi o gare dovrebbero produrre passi differenti anche sulla stessa distanza.',
          }}
        />
        <InsightCard
          eyebrow="Escursione cardiaca"
          title="Rapporto FC massima / media"
          value={analysis.latestHeartRateRatio == null
            ? '—'
            : `${analysis.latestHeartRateRatio.toLocaleString('it-IT', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}×`}
          description={analysis.latestHeartRateRatio == null
            ? 'Servono sia la FC media sia la FC massima.'
            : `Il picco è stato ${((analysis.latestHeartRateRatio - 1) * 100).toLocaleString(
              'it-IT',
              { maximumFractionDigits: 1 },
            )}% sopra la FC media.`}
          progress={analysis.latestHeartRateRatio == null
            ? 0
            : Math.min(100, Math.max(0, ((analysis.latestHeartRateRatio - 1) / 0.3) * 100))}
          progressLabel="Escursione tra intensità media e picco"
          meta={analysis.heartRateRatioReference == null
            ? 'Storico non disponibile'
            : `Mediana ${analysis.heartRateRatioReference.toLocaleString('it-IT', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}× · ${analysis.heartRateRatioSampleCount} corse`}
          periodLabel={analyzedPeriod}
          information={{
            meaning: 'Rappresenta quanto il picco cardiaco della corsa si è allontanato dalla frequenza cardiaca mantenuta mediamente.',
            calculation: 'Dividiamo la FC massima registrata nell’attività per la FC media. Un rapporto di 1,15× equivale a un picco del 15% superiore alla media.',
            interpretation: 'Un rapporto alto indica una maggiore escursione o presenza di picchi, ma non è automaticamente positivo o negativo: dipende dal tipo di allenamento.',
            caveat: 'Un singolo picco errato del sensore può aumentare il rapporto. Per interpretarlo correttamente va considerato insieme al tipo di seduta e al grafico cardiaco completo.',
          }}
        />
      </section>

      <ExpectedPaceDeviationChart historical={analysis.allPrevious} latest={analysis.latest} />

      <EffortScatter historical={analysis.allPrevious} latest={analysis.latest} />

      <DistanceEffortScatter historical={analysis.allPrevious} latest={analysis.latest} />

      <LatestRunPromptPanel analysis={analysis} activities={activities} />
    </div>
  )
}

export default Dashboard
