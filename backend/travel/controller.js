const { getSession, updateSession } = require('./session')
const { resolveDate } = require('./dateParser')
const { getWeather } = require('./weatherService')
const { getRoute } = require('./routeService')
const { groqChat } = require('./llm')
const { fallbackText } = require('./fallbackText')
const {
  SUPPORTED_LANGUAGES,
  buildExtractionMessages,
  buildFollowUpMessages,
  buildDateClarificationMessages,
  buildExplainMessages,
} = require('./travelPrompt')

const REQUIRED_FIELDS = {
  trip_setup: ['origin', 'destination', 'date'],
  weather: ['destination', 'date'],
  route: ['origin', 'destination'],
}

function todayISO() {
  return new Date().toISOString().split('T')[0]
}

async function explain(session, action, data) {
  try {
    const text = await groqChat(buildExplainMessages(session, action, data))
    return text.trim()
  } catch (error) {
    console.error('[travel] explain failed:', error.message)
    return null
  }
}

async function askFollowUp(session, missingField) {
  try {
    const text = await groqChat(buildFollowUpMessages(session, missingField))
    return text.trim()
  } catch (error) {
    console.error('[travel] follow-up phrasing failed:', error.message)
    return fallbackText(`ask_${missingField}`, session.language || 'en')
  }
}

async function runTool(session, action) {
  if (action === 'weather') {
    let weather
    try {
      weather = await getWeather(session.destination, session.date)
    } catch (error) {
      if (error.code === 'LOCATION_NOT_FOUND') {
        return { type: 'error', language: session.language || 'en', message: fallbackText('location_not_found', session.language) }
      }
      console.error('[travel] weather tool failed:', error.message)
      return { type: 'error', language: session.language || 'en', message: fallbackText('weather_failed', session.language) }
    }
    if (weather.unavailable) {
      return { type: 'error', language: session.language || 'en', message: fallbackText('weather_unavailable_date', session.language) }
    }
    const explanation = await explain(session, 'weather', weather)
    return { type: 'result', language: session.language || 'en', action: 'weather', data: weather, explanation }
  }

  if (action === 'route') {
    let route
    try {
      route = await getRoute(session.origin, session.destination)
    } catch (error) {
      if (error.code === 'LOCATION_NOT_FOUND') {
        return { type: 'error', language: session.language || 'en', message: fallbackText('location_not_found', session.language) }
      }
      console.error('[travel] route tool failed:', error.message)
      return { type: 'error', language: session.language || 'en', message: fallbackText('route_failed', session.language) }
    }
    const explanation = await explain(session, 'route', route)
    return { type: 'result', language: session.language || 'en', action: 'route', data: route, explanation }
  }

  return { type: 'error', language: session.language || 'en', message: fallbackText('generic_error', session.language) }
}

async function handleMessage(sessionId, message) {
  let session = getSession(sessionId)

  if (!message || !message.trim()) {
    return { type: 'error', language: session.language || 'en', message: fallbackText('empty_input', session.language) }
  }

  let extraction
  try {
    extraction = await groqChat(buildExtractionMessages(session, message, todayISO()), { json: true })
  } catch (error) {
    console.error('[travel] extraction failed:', error.message)
    const language = session.language || 'en'
    return { type: 'error', language, message: error.code === 'MISSING_ENV' ? fallbackText('service_unavailable', language) : fallbackText('generic_error', language) }
  }

  const language = SUPPORTED_LANGUAGES.includes(extraction.language) ? extraction.language : (session.language || 'en')
  // Intent is sticky once set: a short follow-up answer (a place name, a date)
  // must fill the existing slot, not let the LLM reinterpret it as a new intent.
  const intentToUse = session.intent && session.intent !== 'unknown'
    ? session.intent
    : (extraction.intent && extraction.intent !== 'unknown' ? extraction.intent : null)
  session = updateSession(sessionId, {
    language,
    origin: extraction.origin,
    destination: extraction.destination,
    intent: intentToUse,
  })

  if (extraction.date_text) {
    const resolved = resolveDate(extraction.date_text, new Date())
    if (resolved.ambiguous) {
      const question = resolved.suggestedISO
        ? await (async () => {
            try {
              return (await groqChat(buildDateClarificationMessages(session, resolved.suggestedISO))).trim()
            } catch {
              return `${fallbackText('ask_date', language)} (${resolved.suggestedISO}?)`
            }
          })()
        : fallbackText('ask_date', language)
      return { type: 'clarification', language, message: question }
    }
    if (resolved.iso) {
      session = updateSession(sessionId, { date: resolved.iso })
    }
  }

  const intent = session.intent || 'unknown'
  if (intent === 'unknown') {
    return { type: 'clarification', language, message: extraction.clarification_question || fallbackText('ask_destination', language) }
  }

  const required = REQUIRED_FIELDS[intent] || []
  const missing = required.filter(field => !session[field])

  if (missing.length) {
    if (extraction.clarification_needed && extraction.clarification_question) {
      return { type: 'clarification', language, message: extraction.clarification_question }
    }
    const question = await askFollowUp(session, missing[0])
    return { type: 'clarification', language, message: question }
  }

  if (intent === 'trip_setup') {
    return {
      type: 'trip_ready',
      language,
      trip: { origin: session.origin, destination: session.destination, date: session.date },
      actions: ['weather', 'route'],
    }
  }

  return runTool(session, intent)
}

async function handleAction(sessionId, action) {
  const session = getSession(sessionId)
  if (!['weather', 'route'].includes(action)) {
    return { type: 'error', language: session.language || 'en', message: fallbackText('generic_error', session.language) }
  }

  const required = REQUIRED_FIELDS[action]
  const missing = required.filter(field => !session[field])
  if (missing.length) {
    const question = await askFollowUp(session, missing[0])
    return { type: 'clarification', language: session.language || 'en', message: question }
  }

  return runTool(session, action)
}

module.exports = { handleMessage, handleAction }
