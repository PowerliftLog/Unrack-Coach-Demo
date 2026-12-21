export function localToday(now = new Date()): string {
  return `${String(now.getFullYear()).padStart(4, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const shortDateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

export function shortDate(iso: string): string {
  return shortDateFormatter.format(new Date(`${iso}T12:00:00`))
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })

/** A timestamp as a coach reads it: "Dec 7, 2026, 6:00 PM" (no seconds). */
export function dateTime(value: string | number | Date): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unknown time' : dateTimeFormatter.format(date)
}
