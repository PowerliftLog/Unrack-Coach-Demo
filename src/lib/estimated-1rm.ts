type LoggedSet = {
  weight: number | null
  reps: number | null
  unit: 'lb' | 'kg' | null
  completed: boolean
  rpe?: number | null
}

// pwa/index.html's RTS chart, by reps 1–10 and RPE 5–10 in half-point steps.
const rpeTable = [
  [0.835, 0.849, 0.863, 0.878, 0.892, 0.907, 0.922, 0.939, 0.955, 0.978, 1.000],
  [0.808, 0.822, 0.835, 0.849, 0.863, 0.878, 0.892, 0.907, 0.922, 0.939, 0.955],
  [0.781, 0.794, 0.808, 0.822, 0.835, 0.849, 0.863, 0.878, 0.892, 0.907, 0.922],
  [0.755, 0.768, 0.781, 0.794, 0.808, 0.822, 0.835, 0.849, 0.863, 0.878, 0.892],
  [0.730, 0.742, 0.755, 0.768, 0.781, 0.794, 0.808, 0.822, 0.835, 0.849, 0.863],
  [0.705, 0.717, 0.730, 0.742, 0.755, 0.768, 0.781, 0.794, 0.808, 0.822, 0.835],
  [0.681, 0.693, 0.705, 0.717, 0.730, 0.742, 0.755, 0.768, 0.781, 0.794, 0.808],
  [0.658, 0.669, 0.681, 0.693, 0.705, 0.717, 0.730, 0.742, 0.755, 0.768, 0.781],
  [0.636, 0.647, 0.658, 0.669, 0.681, 0.693, 0.705, 0.717, 0.730, 0.742, 0.755],
  [0.614, 0.625, 0.636, 0.647, 0.658, 0.669, 0.681, 0.693, 0.705, 0.717, 0.730],
]

const kgToLb = 2.2046

function estimate(set: LoggedSet): { value: number; method: 'rpe' | 'epley' } | null {
  const { completed, reps, rpe, unit, weight } = set
  if (!completed || weight === null || !Number.isFinite(weight) || weight <= 0
    || reps === null || !Number.isInteger(reps) || reps < 1
    || (unit !== 'lb' && unit !== 'kg')) return null
  const pounds = unit === 'kg' ? weight * kgToLb : weight
  if (rpe != null && rpe >= 5) {
    const fraction = rpeTable[Math.min(reps, 10) - 1][Math.round(rpe * 2) - 10]
    if (fraction) {
      const value = Math.round(pounds / fraction)
      if (value) return { value, method: 'rpe' }
    }
  }
  const value = reps === 1 ? pounds : Math.round(pounds * (1 + reps / 30))
  return value ? { value, method: 'epley' } : null
}

export function estimatedOneRepMax(set: LoggedSet): number | null {
  return estimate(set)?.value ?? null
}

export function bestSessionEstimatedOneRepMax(sets: LoggedSet[]): number | null {
  let best: ReturnType<typeof estimate> = null
  for (const set of sets) {
    const result = estimate(set)
    if (result && (!best || (result.method === best.method ? result.value > best.value : result.method === 'rpe'))) {
      best = result
    }
  }
  return best?.value ?? null
}
