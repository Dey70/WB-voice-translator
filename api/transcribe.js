import { Buffer } from 'node:buffer'
import process from 'node:process'

const MAX_AUDIO_BYTES = 12 * 1024 * 1024
const SUPPORTED_LANGUAGES = new Set(['bn-IN', 'hi-IN', 'en-IN', 'en-US', 'ne-NP'])

const send = (res, status, payload) => {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

const readBody = async (req) => {
  if (Buffer.isBuffer(req.body)) return req.body
  if (typeof req.body === 'string') return Buffer.from(req.body, 'binary')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_AUDIO_BYTES) throw Object.assign(new Error('Audio recording is too large.'), { status: 413 })
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

const parseMultipart = (body, contentType) => {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType)?.slice(1).find(Boolean)
  if (!boundary) throw Object.assign(new Error('Invalid multipart upload.'), { status: 400 })
  const marker = Buffer.from(`--${boundary}`)
  const fields = {}
  let audio = null
  let cursor = body.indexOf(marker)

  while (cursor !== -1) {
    const next = body.indexOf(marker, cursor + marker.length)
    if (next === -1) break
    let part = body.subarray(cursor + marker.length, next)
    if (part.subarray(0, 2).toString() === '\r\n') part = part.subarray(2)
    if (part.subarray(-2).toString() === '\r\n') part = part.subarray(0, -2)
    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'))
    if (headerEnd > -1) {
      const headers = part.subarray(0, headerEnd).toString('utf8')
      const data = part.subarray(headerEnd + 4)
      const disposition = /content-disposition:\s*form-data;\s*name="([^"]+)"(?:;\s*filename="([^"]*)")?/i.exec(headers)
      const mime = /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim()
      if (disposition?.[1] === 'audio' && disposition[2]) {
        audio = { data, filename: disposition[2] || 'speech', type: mime || 'application/octet-stream' }
      } else if (disposition?.[1]) fields[disposition[1]] = data.toString('utf8')
    }
    cursor = next
  }
  return { fields, audio }
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.statusCode = 204
    return res.end()
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed.' })

  try {
    const contentType = req.headers['content-type'] || ''
    if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
      return send(res, 415, { error: 'Expected a multipart audio upload.' })
    }
    const { fields, audio } = parseMultipart(await readBody(req), contentType)
    const language = String(fields.language || '').trim()
    const speakerId = String(fields.speakerId || 'main').trim()
    const mode = String(fields.mode || 'normal').trim()
    const durationMs = Math.max(0, Number(fields.durationMs) || 0)
    if (!audio?.data?.length) return send(res, 400, { error: 'No audio recording was received.' })
    if (!SUPPORTED_LANGUAGES.has(language)) return send(res, 400, { error: 'Unsupported transcription language.' })

    const apiKey = process.env.GROQ_API_KEY
    if (!apiKey) {
      return send(res, 503, { error: 'Backup transcription is not configured on this server.' })
    }

    const form = new FormData()
    form.append('file', new Blob([audio.data], { type: audio.type }), audio.filename)
    form.append('model', process.env.GROQ_TRANSCRIBE_MODEL || 'whisper-large-v3')
    form.append('language', language.split('-')[0])

    const callProvider = async () => {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 25000)
      try {
        return await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          body: form,
          signal: controller.signal,
        })
      } finally {
        clearTimeout(timeout)
      }
    }

    // Groq occasionally returns transient 429/5xx under load (e.g. two speakers
    // in quick succession in conversation mode). Retry once after a short
    // backoff before failing the recording outright.
    let upstream = await callProvider()
    if (!upstream.ok && (upstream.status === 429 || upstream.status >= 500)) {
      await new Promise((resolve) => setTimeout(resolve, 500))
      upstream = await callProvider()
    }
    const result = await upstream.json().catch(() => ({}))
    if (!upstream.ok) {
      console.error('[transcribe] provider error', upstream.status, result?.error?.message || '')
      const transient = upstream.status === 429 || upstream.status >= 500
      return send(res, 502, {
        error: transient
          ? 'Speech-to-text is busy right now. Please try again in a moment.'
          : 'Speech-to-text failed. Please try again or type manually.',
      })
    }
    const text = String(result.text || '').trim()
    if (!text) return send(res, 422, { error: 'No speech could be transcribed.' })
    return send(res, 200, { text, provider: 'groq', language, speakerId, mode, durationMs })
  } catch (error) {
    console.error('[transcribe] request failed', error?.name, error?.message)
    return send(res, error?.status || (error?.name === 'AbortError' ? 504 : 500), {
      error: error?.name === 'AbortError' ? 'Backup transcription timed out.' : (error?.message || 'Transcription failed.'),
    })
  }
}
