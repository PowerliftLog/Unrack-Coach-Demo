import { COMP_KEYWORDS, LIFT_GROUP_DISQUALIFIERS, LIFT_GROUPS, SYNONYM_MAP, VARIATION_MODIFIERS } from './lift-rules.generated'

export type CompetitionLift = keyof typeof COMP_KEYWORDS

const competitionGroups = Object.keys(COMP_KEYWORDS) as CompetitionLift[]
const liftGroups = Object.keys(LIFT_GROUPS) as CompetitionLift[]
const synonyms: Record<string, string> = SYNONYM_MAP

function sanitize(name: string) {
  return name
    .replace(/[‘’‚＇]/g, "'")
    .replace(/[“”„＂]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/×/g, 'x')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim()
}

// Mirrors canonicalizeLift in pwa/parsers.js.
export function canonicalizeLift(name: string): string {
  const base = sanitize(name.replace(/^(.+?)\s*\[.*\]$/, '$1').replace(/\s+backdowns?\s*$/i, ''))
  const key = base.toLowerCase().replace(/[,.:;!?]+$/, '').trim()
  return Object.hasOwn(synonyms, key) ? synonyms[key] : base
}

// Match competition names on the raw name, as in the athlete app's isCompLift.
export function competitionLift(name: string | null | undefined): CompetitionLift | null {
  if (!name) return null
  const n = sanitize(name).toLowerCase()
    .replace(/\s*\[.*\]$/, '')
    .replace(/\s+backdowns?\s*$/, '')
    .replace(/\s*w\/?\/?\s*(belt|wraps?|sleeves?|straps?)\s*$/i, '')
    .replace(/\s*with\s+(belt|wraps?|sleeves?|straps?)\s*$/i, '')
    .trim()
  if (VARIATION_MODIFIERS.some(modifier => n.includes(modifier))) return null
  return competitionGroups.find(lift => COMP_KEYWORDS[lift].includes(n)) ?? null
}

function classifyLiftBase(name: string): CompetitionLift | null {
  const n = sanitize(name).toLowerCase()
  if (LIFT_GROUP_DISQUALIFIERS.some(word => n.includes(word))) return null
  return liftGroups.find(lift => LIFT_GROUPS[lift].some(word => n.includes(word))) ?? null
}

const extraDisqualifiers = /\b(?:overhead|ohp|military|shoulder\s+press|push\s+press|leg\s+press|good\s+mornings?|push\s*ups?|pull\s*ups?|chin\s*ups?|pull\s+overs?)\b/
const disqualifierRe = new RegExp(
  '\\b(?:' + LIFT_GROUP_DISQUALIFIERS.map(d => d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[\\s-]')).join('|') + ')(?:es|s)?\\b',
)
const benchPressRe = /\bpress(?:es)?\b/
const benchCueRe = /\b(?:incline|decline|floor|board|pin|close\s+grip|wide\s+grip|narrow\s+grip|buffalo|duffalo|cambered|swiss|football|bamboo|kadillac|earthquake)\b/
const notBarbellRe = /\b(?:dbs?|dumbbells?|kbs?|kettlebells?|smith|machine|cable|hammer[\s-]+strength|plate[\s-]+loaded|body[\s-]*weight|bw|v[\s-]+squats?|(?:air|pistol|sissy|pendulum|lever|leverage|belt|split)\b.*\bsquats?)\b/i

// Mirrors liftFamily in pwa/index.html: normalises name, applies word-boundary disqualifiers and general press rules.
export function liftFamily(name: string | null | undefined): CompetitionLift | null {
  if (!name) return null
  const canonical = canonicalizeLift(name)
  const clean = sanitize(canonical).toLowerCase()
    .replace(/\s*\[.*\]$/, '')
    .replace(/\s+backdowns?\s*$/, '')
    .replace(/[,.:;!?]+$/, '')
    .replace(/-/g, ' ')
    .replace(/\bsling\s+shot\b/g, 'slingshot')
    .replace(/\bdl\b/g, 'deadlift')
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) return null
  if (extraDisqualifiers.test(clean) || disqualifierRe.test(clean)) return null
  const comp = competitionLift(name) ?? competitionLift(canonical) ?? competitionLift(clean)
  if (comp) return comp
  const safe = clean.split(' ').filter(w => !LIFT_GROUP_DISQUALIFIERS.some(d => w.includes(d))).join(' ')
  const base = classifyLiftBase(safe)
  if (base) return base
  if (benchPressRe.test(clean) && benchCueRe.test(clean)) return 'bench'
  return null
}

// The athlete app groups logged lifts by their canonical display label.
export function canonicalLiftFamily(name: string): CompetitionLift | null {
  return liftFamily(canonicalizeLift(name))
}

// Mirrors isAutoTrackedLift in pwa/index.html: barbell family lifts are always tracked, other versions are opt-in.
export function autoTrackedLift(name: string | null | undefined): boolean {
  if (!name) return false
  if (notBarbellRe.test(name) || notBarbellRe.test(canonicalizeLift(name))) return false
  return liftFamily(name) !== null
}
