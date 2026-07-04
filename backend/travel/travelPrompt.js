const SUPPORTED_LANGUAGES = ['en', 'hi', 'bn', 'ne']

function buildExtractionMessages(session, message, todayISO) {
  const system = `You are the language-understanding layer of a travel assistant supporting English (en), Hindi (hi), Bengali (bn) and Nepali (ne) only.
Today's date is ${todayISO}. Do not invent facts, distances, or weather — you only extract structured intent.

Given the conversation's known trip state and the user's newest message, return ONLY a JSON object with this exact shape:
{
  "language": "en" | "hi" | "bn" | "ne",
  "intent": "trip_setup" | "weather" | "route" | "unknown",
  "origin": string or null,
  "destination": string or null,
  "date_text": string or null,
  "clarification_needed": boolean,
  "clarification_question": string or null
}

Rules:
- "language" is the language of the user's CURRENT message (detect it even if it differs from prior turns).
- Only set origin/destination/date_text when the CURRENT message provides them or clearly confirms a previously-asked value; otherwise use null so existing session values are kept.
- "origin" and "destination" MUST be transliterated/translated into their standard English (Latin-script) place name (e.g. "Kolkata", "Bagdogra", "Gangtok") even when the user wrote them in Bengali, Hindi, or Nepali script — these values are sent to an English-language geocoding service.
- "date_text" MUST be normalized into an English canonical phrase regardless of the input language — one of "today", "tomorrow", "day after tomorrow", an English weekday name (e.g. "monday", optionally prefixed "next"), an ISO date "YYYY-MM-DD", or "<day> <english month name>" (e.g. "5 august"). Never leave it in the original language or script.
- Set "clarification_needed": true and write "clarification_question" IN THE DETECTED LANGUAGE whenever the message is a place name or date answering a previous question but intent/origin/destination is still incomplete for what the user is trying to do.
- Never fabricate an origin, destination, or date that the user did not state.`

  return [
    { role: 'system', content: system },
    {
      role: 'user',
      content: JSON.stringify({
        known_session: {
          language: session.language,
          origin: session.origin,
          destination: session.destination,
          date: session.date,
          intent: session.intent,
        },
        user_message: message,
      }),
    },
  ]
}

function buildFollowUpMessages(session, missingField) {
  const fieldPrompt = { origin: 'the trip origin (where they are travelling FROM)', destination: 'the trip destination (where they are travelling TO)', date: 'the travel date' }[missingField]
  const system = `You write a single short follow-up question for a travel assistant, in language code "${session.language || 'en'}" (en/hi/bn/ne). Ask the user for ${fieldPrompt}. Return ONLY the question text, no quotes, no JSON.`
  return [
    { role: 'system', content: system },
    { role: 'user', content: `Known so far: origin=${session.origin}, destination=${session.destination}, date=${session.date}` },
  ]
}

function buildDateClarificationMessages(session, suggestionISO) {
  const system = `You write a single short clarification question for a travel assistant, in language code "${session.language || 'en'}" (en/hi/bn/ne). The user gave an ambiguous day-of-month with no clear month. Ask them to confirm whether they mean the date ${suggestionISO} (format it naturally, e.g. "5 August 2026"). Return ONLY the question text.`
  return [
    { role: 'system', content: system },
    { role: 'user', content: 'Ask for confirmation.' },
  ]
}

function buildExplainMessages(session, action, data) {
  const system = `You are the explanation layer of a travel assistant. You NEVER invent facts — you only explain the JSON data given to you, in language code "${session.language || 'en'}" (en/hi/bn/ne). Do not translate or alter numeric values, dates, or place names — only explain them naturally in the target language. Keep it to 2-4 short sentences. Return ONLY the explanation text, no JSON, no quotes.`
  return [
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify({ action, data }) },
  ]
}

module.exports = {
  SUPPORTED_LANGUAGES,
  buildExtractionMessages,
  buildFollowUpMessages,
  buildDateClarificationMessages,
  buildExplainMessages,
}
