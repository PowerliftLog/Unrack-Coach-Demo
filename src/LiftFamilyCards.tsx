import { useState } from 'react'
import type { PowerliftPoint, PowerliftSeries } from './PowerliftTrend'
import './lift-family-cards.css'

// The athlete app's Metrics cards, for the coach: one card per lift family (Squat, Bench, Deadlift). Pills at
// the top pick a lift in the family (the competition lift and each logged variation), and the card shows that
// lift's current estimated 1RM and its trend. Each lift keeps its own numbers.
const familyLabel = { squat: 'Squat', bench: 'Bench', deadlift: 'Deadlift' } as const
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
const shortDate = (date: string) => new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })

type Lift = { key: string; name: string; points: PowerliftPoint[] }

function clean(points: PowerliftPoint[]) {
  return points.filter(point => Number.isFinite(point.estimated1rm) && point.estimated1rm >= 0 && Number.isFinite(Date.parse(point.date)))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
}

function familyLifts(series: PowerliftSeries): Lift[] {
  const comp = { key: 'competition', name: series.name, points: clean(series.points) }
  const variations = [...(series.variations ?? [])].sort((a, b) => a.name.localeCompare(b.name))
    .map(variation => ({ key: `variation:${variation.name}`, name: variation.name, points: clean(variation.points) }))
  return [comp, ...variations].filter(lift => lift.points.length > 0)
}

function LiftChart({ lift, unit }: { lift: Lift; unit: string }) {
  const values = lift.points.map(point => point.estimated1rm)
  const best = Math.max(...values)
  const step = unit === 'kg' ? 5 : 10
  let low = Math.floor(Math.min(...values) / step) * step
  let high = Math.ceil(best / step) * step
  if (high - low < step * 2) { low -= step; high += step }
  low = Math.max(0, low)
  const width = 320, height = 132, left = 40, right = 312, top = 10, bottom = 104
  const x = (index: number) => lift.points.length === 1 ? (left + right) / 2 : left + (right - left) * index / (lift.points.length - 1)
  const y = (value: number) => bottom - (bottom - top) * (value - low) / (high - low)
  const mid = Math.round((low + high) / 2)
  const line = lift.points.map((point, index) => `${x(index)},${y(point.estimated1rm)}`).join(' ')
  const labels = lift.points.length > 2 ? [0, Math.floor((lift.points.length - 1) / 2), lift.points.length - 1] : lift.points.map((_, index) => index)
  return <svg className="lf-chart" viewBox={`0 0 ${width} ${height}`} role="img"
    aria-label={`${lift.name} estimated 1RM in ${unit}: ${lift.points.map(point => `${shortDate(point.date)} ${number.format(point.estimated1rm)}`).join(', ')}`}>
    {[high, mid, low].map(value => <g key={value}>
      <line x1={left} x2={right} y1={y(value)} y2={y(value)} className="lf-grid" />
      <text x={left - 6} y={y(value) + 3} textAnchor="end" className="lf-axis">{value}{unit}</text>
    </g>)}
    <line x1={left} x2={right} y1={y(best)} y2={y(best)} className="lf-best" />
    {lift.points.length > 1 && <polygon className="lf-area" points={`${x(0)},${bottom} ${line} ${x(lift.points.length - 1)},${bottom}`} />}
    {lift.points.length > 1 && <polyline className="lf-line" points={line} />}
    {lift.points.map((point, index) => <circle key={`${point.date}-${index}`} className="lf-point" cx={x(index)} cy={y(point.estimated1rm)}
      r={index === lift.points.length - 1 ? 3.5 : 2.5}><title>{`${shortDate(point.date)} · ${number.format(point.estimated1rm)} ${unit}`}</title></circle>)}
    {labels.map(index => <text key={index} x={x(index)} y={height - 8} className="lf-axis"
      textAnchor={lift.points.length === 1 ? 'middle' : index === 0 ? 'start' : index === lift.points.length - 1 ? 'end' : 'middle'}>
      {shortDate(lift.points[index].date)}</text>)}
  </svg>
}

function FamilyCard({ series, unit }: { series: PowerliftSeries; unit: string }) {
  const lifts = familyLifts(series)
  const [chosen, setChosen] = useState<string>()
  const active = lifts.find(lift => lift.key === chosen) ?? lifts[0]
  const current = active?.points.at(-1)?.estimated1rm
  const family = familyLabel[series.lift]
  return <section className="lf-card" data-lift={series.lift} aria-label={`${family} estimated 1RM`}>
    <header className="lf-head">
      <h3>{family}</h3>
      <div className="lf-current">
        <strong>{current === undefined ? '—' : number.format(current)}{current !== undefined && <span> {unit}</span>}</strong>
        <small>Current est. 1RM</small>
      </div>
    </header>
    {lifts.length > 0 && <div className="lf-pills" role="tablist" aria-label={`${family} lifts`}>
      {lifts.map(lift => <button key={lift.key} type="button" role="tab" aria-selected={lift === active}
        onClick={() => setChosen(lift.key)}>{lift.name}</button>)}
    </div>}
    {active ? <LiftChart lift={active} unit={unit} /> : <p className="lf-empty">No logged sets yet.</p>}
    {active && <p className="lf-foot">{active.points.length === 1 ? '1 session' : `${active.points.length} sessions`}</p>}
  </section>
}

export function LiftFamilyCards({ series, unit = 'lb' }: { series: PowerliftSeries[]; unit?: 'lb' | 'kg' }) {
  return <div className="lf-cards">
    {(['squat', 'bench', 'deadlift'] as const).map(lift => {
      const item = series.find(entry => entry.lift === lift) ?? { lift, name: familyLabel[lift], points: [] }
      return <FamilyCard key={lift} series={item} unit={unit} />
    })}
  </div>
}
