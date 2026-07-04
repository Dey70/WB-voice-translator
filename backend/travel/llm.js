const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions'
const MODEL = process.env.TRAVEL_LLM_MODEL || 'llama-3.3-70b-versatile'

async function groqChat(messages, { json = false } = {}) {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) {
    const error = new Error('GROQ_API_KEY is not configured.')
    error.code = 'MISSING_ENV'
    throw error
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    const upstream = await fetch(GROQ_CHAT_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature: 0.2,
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      }),
    })
    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '')
      throw new Error(`Groq LLM request failed (${upstream.status}): ${detail.slice(0, 200)}`)
    }
    const data = await upstream.json()
    const content = data.choices?.[0]?.message?.content
    if (!content) throw new Error('Groq LLM returned an empty response.')
    if (!json) return content
    try {
      return JSON.parse(content)
    } catch {
      const error = new Error('Groq LLM returned invalid JSON.')
      error.code = 'PARSE_FAILURE'
      throw error
    }
  } finally {
    clearTimeout(timeout)
  }
}

module.exports = { groqChat }
