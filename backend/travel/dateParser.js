// Resolves natural-language date phrases into ISO dates using the server's
// real current date — the LLM is never trusted to invent "today".

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

function toISO(date) {
  return date.toISOString().split('T')[0]
}

function addDays(date, days) {
  const d = new Date(date)
  d.setUTCDate(d.getUTCDate() + days)
  return d
}

// Returns { iso } on success, or { ambiguous: true, reason } when the phrase
// needs clarification (e.g. a day-of-month with no clear month).
function resolveDate(rawText, now = new Date()) {
  if (!rawText || !rawText.trim()) return { iso: null }
  const text = rawText.trim().toLowerCase()
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const parsed = new Date(text + 'T00:00:00Z')
    if (!isNaN(parsed.getTime())) return { iso: text }
  }

  if (text === 'today') return { iso: toISO(today) }
  if (text === 'tomorrow') return { iso: toISO(addDays(today, 1)) }
  if (text.includes('day after tomorrow')) return { iso: toISO(addDays(today, 2)) }

  const weekdayMatch = WEEKDAYS.find(w => text.includes(w))
  if (weekdayMatch) {
    const targetDow = WEEKDAYS.indexOf(weekdayMatch)
    const currentDow = today.getUTCDay()
    let delta = (targetDow - currentDow + 7) % 7
    if (delta === 0 || text.includes('next')) delta += 7
    return { iso: toISO(addDays(today, delta)) }
  }

  // Day-of-month only (e.g. "5th", "on the 5") — month is genuinely unclear.
  if (/^(?:on\s+the\s+)?\d{1,2}(?:st|nd|rd|th)?$/.test(text)) {
    const day = parseInt(text, 10)
    const guessMonth = today.getUTCMonth() + (day < today.getUTCDate() ? 1 : 0)
    const guessDate = new Date(Date.UTC(today.getUTCFullYear(), guessMonth, day))
    return {
      ambiguous: true,
      reason: 'month_unclear',
      day,
      suggestedISO: toISO(guessDate),
    }
  }

  // "5th August", "August 5", "5 August 2026" etc.
  const monthMatch = MONTHS.find(m => text.includes(m))
  if (monthMatch) {
    const dayMatch = text.match(/\d{1,2}/)
    const yearMatch = text.match(/\d{4}/)
    if (dayMatch) {
      const day = parseInt(dayMatch[0], 10)
      const monthIndex = MONTHS.indexOf(monthMatch)
      let year = yearMatch ? parseInt(yearMatch[0], 10) : today.getUTCFullYear()
      let candidate = new Date(Date.UTC(year, monthIndex, day))
      if (!yearMatch && candidate < today) candidate = new Date(Date.UTC(year + 1, monthIndex, day))
      if (!isNaN(candidate.getTime()) && candidate.getUTCDate() === day) {
        return { iso: toISO(candidate) }
      }
    }
  }

  return { ambiguous: true, reason: 'unrecognised' }
}

module.exports = { resolveDate }
