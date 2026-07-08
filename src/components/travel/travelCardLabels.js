// Fixed UI-chrome translations for the weather/route result cards. These are
// static captions (not LLM output) — kept separate from the factual API
// values they label, so numbers/dates are never at risk of mistranslation.
export const CARD_LABELS = {
  humidity:  { en: 'Humidity',    hi: 'आर्द्रता',      bn: 'আর্দ্রতা',     ne: 'आर्द्रता' },
  rain:      { en: 'Rain chance', hi: 'बारिश की संभावना', bn: 'বৃষ্টির সম্ভাবনা', ne: 'वर्षाको सम्भावना' },
  wind:      { en: 'Wind',        hi: 'हवा',          bn: 'বাতাস',       ne: 'हावा' },
  distance:  { en: 'Distance',    hi: 'दूरी',          bn: 'দূরত্ব',       ne: 'दूरी' },
  duration:  { en: 'Drive time',  hi: 'यात्रा समय',      bn: 'ভ্রমণ সময়',    ne: 'यात्रा समय' },
  warning:   { en: 'Warning',     hi: 'चेतावनी',       bn: 'সতর্কতা',      ne: 'चेतावनी' },
  liveRoute: { en: 'Live route',  hi: 'लाइव मार्ग',     bn: 'লাইভ রুট',     ne: 'प्रत्यक्ष मार्ग' },
  estRoute:  { en: 'Estimated',   hi: 'अनुमानित',       bn: 'আনুমানিক',     ne: 'अनुमानित' },
}

export const CONDITION_LABELS = {
  Clear:         { en: 'Clear',         hi: 'साफ़',        bn: 'পরিষ্কার',    ne: 'खुल्ला' },
  'Partly Cloudy': { en: 'Partly Cloudy', hi: 'आंशिक बादल', bn: 'আংশিক মেঘলা', ne: 'आंशिक बादल' },
  Fog:           { en: 'Fog',           hi: 'कोहरा',      bn: 'কুয়াশা',     ne: 'कुहिरो' },
  Drizzle:       { en: 'Drizzle',       hi: 'हल्की बारिश', bn: 'হালকা বৃষ্টি', ne: 'सामान्य वर्षा' },
  Rain:          { en: 'Rain',          hi: 'बारिश',      bn: 'বৃষ্টি',      ne: 'वर्षा' },
  Snow:          { en: 'Snow',          hi: 'बर्फ़',       bn: 'তুষার',      ne: 'हिउँ' },
  Thunderstorm:  { en: 'Thunderstorm',  hi: 'आंधी-तूफ़ान',  bn: 'বজ্রঝড়',     ne: 'चट्याङसहितको आँधी' },
  Unknown:       { en: 'Weather',       hi: 'मौसम',       bn: 'আবহাওয়া',     ne: 'मौसम' },
}

export function cardLabel(key, language = 'en') {
  const entry = CARD_LABELS[key]
  return entry?.[language] || entry?.en || key
}

export function conditionLabel(condition, language = 'en') {
  const entry = CONDITION_LABELS[condition] || CONDITION_LABELS.Unknown
  return entry[language] || entry.en
}

export function formatDuration(minutes, language = 'en') {
  const hrs = Math.floor(minutes / 60)
  const mins = minutes % 60
  const hLabel = { en: 'h', hi: 'घं', bn: 'ঘ', ne: 'घ' }[language] || 'h'
  const mLabel = { en: 'm', hi: 'मि', bn: 'মি', ne: 'मि' }[language] || 'm'
  if (hrs === 0) return `${mins}${mLabel}`
  return `${hrs}${hLabel} ${mins}${mLabel}`
}
