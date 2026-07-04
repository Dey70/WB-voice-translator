// In-memory travel session store — fine for a single-instance prototype.
const sessions = new Map()

function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      language: null,
      origin: null,
      destination: null,
      date: null,
      intent: null,
    })
  }
  return sessions.get(sessionId)
}

function updateSession(sessionId, patch) {
  const current = getSession(sessionId)
  const next = { ...current }
  for (const [key, value] of Object.entries(patch)) {
    if (value !== null && value !== undefined && value !== '') next[key] = value
  }
  sessions.set(sessionId, next)
  return next
}

module.exports = { getSession, updateSession }
